import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { KuperKorotkoAdapter } from "../adapters/kuper-korotko.adapter.js";
import { PyaterochkaCatalogAdapter } from "../adapters/pyaterochka-catalog.adapter.js";
import { PyaterochkaSampleAdapter } from "../adapters/pyaterochka-sample.adapter.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..", "..", "..", "..");
const city = {
  cityId: "moscow",
  cityName: "Москва",
  referenceStoreCode: "test-store",
  referenceStoreName: "Test store",
};

describe("retailer adapters", () => {
  it("parses the 5ka catalog export with multiple products and store context", async () => {
    const outDir = resolve(repoRoot, "pyaterochka", "out");
    expect(existsSync(outDir)).toBe(true);
    const adapter = new PyaterochkaCatalogAdapter(outDir);
    const catalog = await adapter.fetchCatalog(city);
    expect(catalog.length).toBeGreaterThanOrEqual(5);
    expect(new Set(catalog.map((item) => item.sourceProductId)).size).toBe(catalog.length);
    expect(catalog.some((item) => item.sourceProductId === "3403476")).toBe(true);

    const butter = catalog.find((item) => item.sourceProductId === "3403476")!;
    const memberships = (butter.payload as { categoryMemberships?: unknown[] }).categoryMemberships ?? [];
    expect(memberships.length).toBeGreaterThanOrEqual(2);

    const raw = adapter.mapToRawSnapshot(butter.payload, city);
    const product = adapter.extractNormalizedFields(raw);
    expect(product.name).toContain("Масло");
    expect(product.ingredientsText).toContain("сливки");
    expect(product.nutrition.fatPer100g).toBe(72.5);
    expect(product.offer.retailerCode).toBe("pyaterochka");
    expect(product.offer.referenceStoreCode).toBe("35XY");
    expect(product.offer.observedAt.toISOString()).toBe("2026-07-22T06:00:00.000Z");

    const unavailable = catalog
      .map((item) => adapter.extractNormalizedFields(adapter.mapToRawSnapshot(item.payload, city)))
      .find((item) => item.sourceProductId === "3403502");
    expect(unavailable?.offer.availability).toBe("unavailable");
  });

  it("still parses the legacy 5ka sample utility file", async () => {
    const sample = resolve(repoRoot, "pyaterochka", "product_result.json");
    expect(existsSync(sample)).toBe(true);
    const adapter = new PyaterochkaSampleAdapter(sample);
    const catalog = await adapter.fetchCatalog(city);
    expect(catalog).toHaveLength(1);
    const product = adapter.extractNormalizedFields(adapter.mapToRawSnapshot(catalog[0].payload, city));
    expect(product.offer.retailerCode).toBe("pyaterochka");
  });

  it("parses the existing Korotko export and keeps composition/images", async () => {
    const outDir = resolve(repoRoot, "Korotko", "out");
    expect(existsSync(outDir)).toBe(true);
    const adapter = new KuperKorotkoAdapter(outDir);
    const catalog = await adapter.fetchCatalog(city);
    expect(catalog.length).toBeGreaterThan(3000);
    expect(new Set(catalog.map((item) => item.sourceProductId)).size).toBe(catalog.length);

    const withComposition = catalog
      .map((item) => adapter.extractNormalizedFields(adapter.mapToRawSnapshot(item.payload, city)))
      .filter((product) => product.ingredientsText && product.imageUrls.length > 0);
    expect(withComposition.length).toBeGreaterThan(2500);
    // A partial category must still surface listing cards so retry/unknown state
    // is visible instead of silently dropping products from the catalog.
    expect(catalog.some((item) => item.sourceProductId === "291768")).toBe(true);
  }, 30000);

  it.each(["2.1", "2.2"])("imports complete per-100g nutrition with provenance from Korotko %s", (version) => {
    const adapter = new KuperKorotkoAdapter(resolve(repoRoot, "Korotko", "out"));
    const raw = adapter.mapToRawSnapshot(
      {
        external_id: "123",
        product_url: "https://kuper.ru/products/123-test",
        name: "Тестовый продукт",
        composition: "Молоко, закваска.",
        source: { extractor_version: version },
        nutrition: {
          basis_g: 100,
          confidence: "confirmed",
          protein_g: 3,
          fat_g: 2.5,
          carb_g: 4.7,
          kcal_per_100g: 55,
          fields: {
            protein_g: { value: 3, source: "general_info", raw_label: "Белки", raw_text: "3 г", confidence: "confirmed" },
            fat_g: { value: 2.5, source: "general_info", raw_label: "Жиры", raw_text: "2,5 г", confidence: "confirmed" },
            carb_g: { value: 4.7, source: "general_info", raw_label: "Углеводы", raw_text: "4,7 г", confidence: "confirmed" },
            kcal_per_100g: { value: 55, source: "general_info", raw_label: "Энергетическая ценность", raw_text: "55 ккал", confidence: "confirmed" },
          },
        },
      },
      city,
    );
    const product = adapter.extractNormalizedFields(raw);
    expect(product.nutrition).toMatchObject({ proteinPer100g: 3, fatPer100g: 2.5, carbsPer100g: 4.7, kcalPer100g: 55 });
    expect(product.nutrition.confidence).toBe("confirmed");
  });

  it("keeps partial 2.2 nutrition without inferring carbs or using the cheese fat percentage", () => {
    const adapter = new KuperKorotkoAdapter("");
    const raw = adapter.mapToRawSnapshot({
      external_id: "332512",
      name: "Умалат Сулугуни 45% 200 г",
      source: { extractor_version: "2.2" },
      general_info: { Жирность: "45 %" },
      nutrition: {
        basis_g: 100, confidence: "likely", protein_g: 21.9, fat_g: 21.2, carb_g: null, kcal_per_100g: 279,
        fields: {
          protein_g: { value: 21.9, source: "nutrition_text", raw_label: "Белки", raw_text: "21.9 г", confidence: "confirmed" },
          fat_g: { value: 21.2, source: "nutrition_text", raw_label: "Жиры", raw_text: "21.2 г", confidence: "confirmed" },
          kcal_per_100g: { value: 279, source: "nutrition_text", raw_label: "Калорийность", raw_text: "279 ккал", confidence: "confirmed" },
        },
      },
    }, city);
    expect(adapter.extractNormalizedFields(raw).nutrition).toMatchObject({
      proteinPer100g: 21.9, fatPer100g: 21.2, carbsPer100g: null, kcalPer100g: 279, confidence: "likely",
    });
  });

  it("does not treat missing v2 provenance as nutrition", () => {
    const adapter = new KuperKorotkoAdapter(resolve(repoRoot, "Korotko", "out"));
    const raw = adapter.mapToRawSnapshot(
      {
        external_id: "124",
        product_url: "https://kuper.ru/products/124-test",
        name: "Тестовый продукт",
        source: { extractor_version: "2.2" },
        nutrition: { basis_g: 100, confidence: "confirmed", fat_g: 26 },
      },
      city,
    );
    expect(adapter.extractNormalizedFields(raw).nutrition.confidence).toBe("unknown");
  });

  it("quarantines conflicting Korotko nutrition instead of importing the numbers", () => {
    const adapter = new KuperKorotkoAdapter("");
    const raw = adapter.mapToRawSnapshot({
      external_id: "126",
      name: "Тестовый продукт",
      source: { extractor_version: "2.2" },
      nutrition: {
        basis_g: 100,
        confidence: "conflict",
        protein_g: 40,
        fat_g: 40,
        carb_g: 40,
        kcal_per_100g: 100,
        fields: {
          protein_g: { value: 40, source: "nutrition_text", raw_label: "Белки", raw_text: "40 г", confidence: "confirmed" },
          fat_g: { value: 40, source: "nutrition_text", raw_label: "Жиры", raw_text: "40 г", confidence: "confirmed" },
          carb_g: { value: 40, source: "nutrition_text", raw_label: "Углеводы", raw_text: "40 г", confidence: "confirmed" },
          kcal_per_100g: { value: 100, source: "nutrition_text", raw_label: "Калорийность", raw_text: "100 ккал", confidence: "confirmed" },
        },
      },
    }, city);
    expect(adapter.extractNormalizedFields(raw).nutrition).toMatchObject({
      proteinPer100g: null, fatPer100g: null, carbsPer100g: null, kcalPer100g: null, confidence: "conflict",
    });
  });

  it("does not trust a pre-2.1 Korotko nutrition payload", () => {
    const adapter = new KuperKorotkoAdapter(resolve(repoRoot, "Korotko", "out"));
    const raw = adapter.mapToRawSnapshot(
      {
        external_id: "125",
        product_url: "https://kuper.ru/products/125-test",
        name: "Тестовый продукт",
        source: { extractor_version: "2.0" },
        nutrition: {
          basis_g: 100,
          confidence: "confirmed",
          protein_g: 3,
          fat_g: 2.5,
          carb_g: 4.7,
          kcal_per_100g: 55,
          fields: {
            protein_g: { value: 3, source: "general_info", raw_label: "Белки", raw_text: "3 г", confidence: "confirmed" },
            fat_g: { value: 2.5, source: "general_info", raw_label: "Жиры", raw_text: "2,5 г", confidence: "confirmed" },
            carb_g: { value: 4.7, source: "general_info", raw_label: "Углеводы", raw_text: "4,7 г", confidence: "confirmed" },
            kcal_per_100g: { value: 55, source: "general_info", raw_label: "Энергетическая ценность", raw_text: "55 ккал", confidence: "confirmed" },
          },
        },
      },
      city,
    );
    expect(adapter.extractNormalizedFields(raw).nutrition.confidence).toBe("unknown");
  });
});
