import { describe, expect, it } from "vitest";
import { buildComparisonRow } from "@smartfood/shared";
import type { ComparisonProduct } from "@smartfood/shared";
import { buildComparisonRows } from "./comparison-rows.js";

const products: ComparisonProduct[] = [
  {
    id: "milk-1",
    name: "Молоко",
    brand: "Smart Farm",
    packageText: "900 мл",
    imageUrl: null,
    nutrition: { proteinPer100g: 3.2, fatPer100g: 3.5, carbsPer100g: 4.7, kcalPer100g: 62, confidence: "confirmed" },
    flags: [{ key: "contains_added_sugar", label: "Добавленный сахар", value: false, confidence: "confirmed", matchedTerms: [], reason: "Не указан" }],
    bestOffer: {
      retailerCode: "vkusvill",
      retailerName: "ВкусВилл",
      cityId: "moscow",
      priceValue: 99,
      priceCurrency: "RUB",
      availability: "in_stock",
      sourceUrl: "https://shop.example.test/milk-1",
      observedAt: "2026-08-01T00:00:00.000Z",
      freshness: "fresh",
    },
  },
];

describe("buildComparisonRows", () => {
  it("keeps drawer row values aligned with the shared comparison utility", () => {
    expect(buildComparisonRows(products)).toEqual(products.map(buildComparisonRow));
  });
});
