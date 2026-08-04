import { describe, expect, it } from "vitest";
import type { BarcodeLookupDto } from "@smartfood/shared";
import { resolveResultCopy } from "./result-copy.js";

function baseDto(overrides: Partial<BarcodeLookupDto>): BarcodeLookupDto {
  return {
    barcode: "4600000000001",
    normalizedBarcode: "4600000000001",
    match: "none",
    confidence: "unknown",
    freshness: "unknown",
    reason: null,
    product: null,
    externalProduct: null,
    ...overrides,
  };
}

describe("resolveResultCopy", () => {
  it("labels a confirmed local match with catalogue provenance", () => {
    const copy = resolveResultCopy(baseDto({
      match: "local",
      confidence: "confirmed",
      freshness: "fresh",
      product: {
        id: "p1", name: "Молоко 3,2%", brand: "Простоквашино", packageText: "950 мл", imageUrl: null,
        nutrition: null, flags: [], bestOffer: null, barcode: "4600000000001", ingredientsText: null, offers: [], sourceUrls: [],
      },
    }));
    expect(copy.provenance).toBe("Из нашего каталога");
    expect(copy.provenanceTone).toBe("local");
    expect(copy.confidenceLabel).toBe("Подтверждено");
    expect(copy.freshnessLabel).toBe("Свежая цена");
    expect(copy.hint).toBeNull();
  });

  it("labels a stale local match with a stale freshness hint", () => {
    const copy = resolveResultCopy(baseDto({
      match: "local",
      confidence: "likely",
      freshness: "stale",
      product: {
        id: "p1", name: "Молоко 3,2%", brand: null, packageText: null, imageUrl: null,
        nutrition: null, flags: [], bestOffer: null, barcode: "4600000000001", ingredientsText: null, offers: [], sourceUrls: [],
      },
    }));
    expect(copy.confidenceLabel).toBe("Скорее всего верно");
    expect(copy.freshnessLabel).toBe("Цена может быть устаревшей");
  });

  it("labels an external match with OFF provenance and hides freshness", () => {
    const copy = resolveResultCopy(baseDto({
      match: "external",
      confidence: "likely",
      externalProduct: {
        source: "openfoodfacts", barcode: "4600000000001", name: "Milk 3.2%", brand: "OFF",
        imageUrl: null, ingredientsText: null, nutrition: null, sourceUrl: "https://world.openfoodfacts.org/product/4600000000001",
      },
    }));
    expect(copy.provenance).toBe("Из Open Food Facts");
    expect(copy.provenanceTone).toBe("external");
    expect(copy.freshnessLabel).toBeNull();
    expect(copy.hint).toContain("Локальных цен нет");
  });

  it("labels invalid-barcode with a formats hint", () => {
    const copy = resolveResultCopy(baseDto({ reason: "invalid-barcode" }));
    expect(copy.title).toBe("Штрихкод не распознан");
    expect(copy.hint).toContain("EAN");
  });

  it("labels conflict with an ambiguity marker", () => {
    const copy = resolveResultCopy(baseDto({ reason: "conflict", confidence: "conflict" }));
    expect(copy.provenance).toBe("Неоднозначное совпадение");
    expect(copy.confidenceLabel).toBe("Требует ручной разметки");
  });

  it("labels not-found with a scan-again hint", () => {
    const copy = resolveResultCopy(baseDto({ reason: "not-found" }));
    expect(copy.provenance).toBe("Ничего не нашли");
    expect(copy.hint).toContain("вручную");
  });
});
