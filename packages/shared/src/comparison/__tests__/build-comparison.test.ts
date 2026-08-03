import { describe, expect, it } from "vitest";
import {
  buildComparisonRow,
  canOpenComparison,
  COMPARISON_MAX_ITEMS,
  toggleComparisonSelection,
} from "../build-comparison.js";
import type { ProductCardDto } from "../../index.js";

function product(overrides: Partial<ProductCardDto> = {}): ProductCardDto {
  return {
    id: "p1",
    name: "Овсяные хлопья",
    brand: "Ясно Поле",
    packageText: "500 г",
    imageUrl: null,
    nutrition: {
      proteinPer100g: 12.3,
      fatPer100g: 6.1,
      carbsPer100g: 61.5,
      kcalPer100g: 366,
      confidence: "confirmed",
    },
    flags: [
      { key: "contains_palm_oil", label: "Пальмовое масло", value: false, confidence: "confirmed", matchedTerms: [], reason: "" },
      { key: "contains_added_sugar", label: "Добавленный сахар", value: true, confidence: "likely", matchedTerms: ["сахар"], reason: "найдено" },
    ],
    bestOffer: {
      retailerCode: "pyaterochka",
      retailerName: "Пятёрочка",
      cityId: "moscow",
      priceValue: 89.9,
      priceCurrency: "RUB",
      availability: "in_stock",
      sourceUrl: null,
      observedAt: "2026-08-01T00:00:00.000Z",
      freshness: "fresh",
    },
    ...overrides,
  };
}

describe("buildComparisonRow", () => {
  it("derives price-per-unit from best offer + packageText", () => {
    const row = buildComparisonRow(product());
    expect(row.pricePerUnit).toEqual({ value: 17.98, base: "per100g" });
  });

  it("groups flags into present and absent buckets by label", () => {
    const row = buildComparisonRow(product());
    expect(row.flagsPresent).toEqual(["Добавленный сахар"]);
    expect(row.flagsAbsent).toEqual(["Пальмовое масло"]);
  });

  it("returns null price-per-unit when the best offer or package text is missing", () => {
    expect(buildComparisonRow(product({ bestOffer: null })).pricePerUnit).toBeNull();
    expect(buildComparisonRow(product({ packageText: null })).pricePerUnit).toBeNull();
  });

  it("rolls up confidence to conflict when any signal conflicts", () => {
    const row = buildComparisonRow(
      product({
        flags: [
          { key: "contains_added_sugar", label: "Сахар", value: true, confidence: "conflict", matchedTerms: [], reason: "" },
        ],
      }),
    );
    expect(row.confidenceState).toBe("conflict");
  });

  it("rolls up confidence to unknown when nothing is known", () => {
    const row = buildComparisonRow(
      product({
        nutrition: null,
        flags: [
          { key: "contains_added_sugar", label: "Сахар", value: null, confidence: "unknown", matchedTerms: [], reason: "" },
        ],
      }),
    );
    expect(row.confidenceState).toBe("unknown");
  });
});

describe("toggleComparisonSelection", () => {
  it("adds new product ids up to the shared ceiling", () => {
    let selection: string[] = [];
    selection = toggleComparisonSelection(selection, "a");
    selection = toggleComparisonSelection(selection, "b");
    selection = toggleComparisonSelection(selection, "c");
    expect(selection).toEqual(["a", "b", "c"]);
    // Fourth toggle is a no-op on add: pinning the ceiling is a user-visible rule.
    selection = toggleComparisonSelection(selection, "d");
    expect(selection).toEqual(["a", "b", "c"]);
    expect(selection.length).toBe(COMPARISON_MAX_ITEMS);
  });

  it("removes an id already in the selection", () => {
    const selection = toggleComparisonSelection(["a", "b"], "a");
    expect(selection).toEqual(["b"]);
  });

  it("keeps the returned array immutable across calls", () => {
    const initial = ["a"];
    const next = toggleComparisonSelection(initial, "b");
    expect(initial).toEqual(["a"]);
    expect(next).toEqual(["a", "b"]);
  });
});

describe("canOpenComparison", () => {
  it("requires at least 2 and at most the shared ceiling", () => {
    expect(canOpenComparison([])).toBe(false);
    expect(canOpenComparison(["a"])).toBe(false);
    expect(canOpenComparison(["a", "b"])).toBe(true);
    expect(canOpenComparison(["a", "b", "c"])).toBe(true);
  });
});
