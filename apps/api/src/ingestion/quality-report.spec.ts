import { describe, expect, it } from "vitest";
import type { NormalizedProductInput } from "@smartfood/ingest";
import { evaluateIngestionQuality } from "./quality-report.js";

function product(overrides: Partial<NormalizedProductInput> = {}): NormalizedProductInput {
  return {
    canonicalKey: "metro:sku-1",
    source: "test",
    retailerCode: "metro",
    sourceProductId: "sku-1",
    sourceUrl: null,
    barcode: null,
    barcodeSource: null,
    barcodeConfidence: "unknown",
    name: "Test",
    brand: null,
    packageText: null,
    imageUrls: [],
    searchText: "test",
    ingredientsText: "молоко",
    ingredientsConfidence: "confirmed",
    nutrition: {
      proteinPer100g: 3,
      fatPer100g: 2,
      carbsPer100g: 4,
      kcalPer100g: 50,
      confidence: "confirmed",
      source: "test",
    },
    flags: [],
    offer: {
      retailerCode: "metro",
      retailerName: "METRO",
      cityId: "moscow",
      referenceStoreCode: null,
      referenceStoreName: null,
      priceValue: 10,
      priceCurrency: "RUB",
      availability: "available",
      sourceUrl: null,
      observedAt: new Date(),
    },
    rawSnapshot: {
      source: "test",
      retailerCode: "metro",
      sourceProductId: "sku-1",
      sourceUrl: null,
      cityId: "moscow",
      referenceStoreCode: null,
      payload: {},
      fetchedAt: new Date(),
    },
    ...overrides,
  };
}

describe("evaluateIngestionQuality", () => {
  it("fails when no products imported", () => {
    const result = evaluateIngestionQuality([], { productsUpserted: 0, offersUpserted: 0, snapshotsCreated: 0 });
    expect(result.qualityGateStatus).toBe("fail");
  });

  it("warns on low ingredients coverage", () => {
    const result = evaluateIngestionQuality(
      [
        product({ ingredientsText: null }),
        product({ canonicalKey: "metro:sku-2", sourceProductId: "sku-2", ingredientsText: null }),
      ],
      { productsUpserted: 2, offersUpserted: 2, snapshotsCreated: 2 },
    );
    expect(result.qualityGateStatus).toBe("warn");
    expect(result.qualityReport.ingredientsCoverage).toBe(0);
  });

  it("passes healthy coverage", () => {
    const result = evaluateIngestionQuality([product()], {
      productsUpserted: 1,
      offersUpserted: 1,
      snapshotsCreated: 1,
    });
    expect(result.qualityGateStatus).toBe("pass");
  });
});
