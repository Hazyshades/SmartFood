import { describe, expect, it } from "vitest";
import type { ProductCardDto } from "@smartfood/shared";
import { buildComparisonRows } from "./comparison-rows.js";

const product: ProductCardDto = {
  id: "protein-yogurt",
  name: "Протеиновый йогурт",
  brand: "SmartFood",
  packageText: "180 г",
  imageUrl: null,
  nutrition: {
    proteinPer100g: 10,
    fatPer100g: 2,
    carbsPer100g: 5,
    kcalPer100g: 80,
    confidence: "confirmed",
  },
  flags: [
    {
      key: "contains_palm_oil",
      label: "Пальмовое масло",
      value: false,
      confidence: "confirmed",
      matchedTerms: [],
      reason: "Не найдено",
    },
  ],
  bestOffer: {
    retailerCode: "vkusvill",
    retailerName: "ВкусВилл",
    cityId: "moscow",
    priceValue: 99,
    priceCurrency: "RUB",
    availability: "in_stock",
    sourceUrl: null,
    observedAt: "2026-08-01T10:00:00.000Z",
    freshness: "fresh",
  },
};

describe("buildComparisonRows", () => {
  it("uses the shared row model for price, nutrition, flags, and confidence", () => {
    const [row] = buildComparisonRows([product]);

    expect(row).toMatchObject({
      id: "protein-yogurt",
      pricePerUnit: { value: 55, base: "per100g" },
      proteinPer100g: 10,
      flagsPresent: [],
      flagsAbsent: ["Пальмовое масло"],
      confidenceState: "confirmed",
    });
  });
});
