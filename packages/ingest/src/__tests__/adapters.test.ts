import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { KuperKorotkoAdapter } from "../adapters/kuper-korotko.adapter.js";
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
  it("parses the 5ka sample with structured nutrients", async () => {
    const sample = resolve(repoRoot, "5ka_product_result.json");
    expect(existsSync(sample)).toBe(true);
    const adapter = new PyaterochkaSampleAdapter(sample);
    const catalog = await adapter.fetchCatalog(city);
    expect(catalog).toHaveLength(1);
    const raw = adapter.mapToRawSnapshot(catalog[0].payload, city);
    const product = adapter.extractNormalizedFields(raw);
    expect(product.name).toContain("Масло");
    expect(product.ingredientsText).toContain("сливки");
    expect(product.nutrition.fatPer100g).toBe(72.5);
    expect(product.offer.retailerCode).toBe("pyaterochka");
  });

  it("parses the existing Korotko export and keeps composition/images", async () => {
    const outDir = resolve(repoRoot, "Korotko", "out");
    expect(existsSync(outDir)).toBe(true);
    const adapter = new KuperKorotkoAdapter(outDir);
    const catalog = await adapter.fetchCatalog(city);
    expect(catalog.length).toBeGreaterThan(4000);

    const withComposition = catalog
      .map((item) => adapter.extractNormalizedFields(adapter.mapToRawSnapshot(item.payload, city)))
      .filter((product) => product.ingredientsText && product.imageUrls.length > 0);
    expect(withComposition.length).toBeGreaterThan(3000);
  }, 30000);
});
