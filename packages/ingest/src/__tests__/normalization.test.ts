import { describe, expect, it } from "vitest";
import { deriveIngredientFlags } from "../normalization/ingredients.js";
import { mergeNutrition, nutritionFrom5kaNutrients, nutritionFromRussianText } from "../normalization/nutrition.js";
import { buildNormalizedProduct } from "../normalization/product.js";
import type { RawProductSnapshotInput } from "../types.js";

describe("ingredient flag normalization", () => {
  it("matches palm oil synonyms", () => {
    const flags = deriveIngredientFlags({
      ingredientsText: "Мука, сахар, олеин пальмовый, ароматизатор.",
    });
    expect(flags.find((x) => x.key === "contains_palm_oil")).toMatchObject({
      value: true,
      confidence: "confirmed",
    });
  });

  it("does not let unknown ingredients silently pass strict filters", () => {
    const flags = deriveIngredientFlags({ ingredientsText: null, marketingText: "Протеиновый батончик" });
    expect(flags.find((x) => x.key === "contains_palm_oil")).toMatchObject({
      value: null,
      confidence: "unknown",
    });
  });

  it("treats explicit sugar in composition as stronger than marketing text", () => {
    const flags = deriveIngredientFlags({
      ingredientsText: "Какао, сахар, молоко сухое.",
      marketingText: "Без сахара на лицевой стороне",
    });
    expect(flags.find((x) => x.key === "contains_added_sugar")).toMatchObject({
      value: true,
      confidence: "confirmed",
    });
  });
});

describe("nutrition normalization", () => {
  it("maps 5ka nutrients to macros", () => {
    const nutrition = nutritionFrom5kaNutrients([
      { value: "1.0", text: "белки" },
      { value: "72.5", text: "жиры" },
      { value: "1.4", text: "углеводы" },
      { value: "662.0", text: "ккал" },
    ]);
    expect(nutrition).toMatchObject({
      proteinPer100g: 1,
      fatPer100g: 72.5,
      carbsPer100g: 1.4,
      kcalPer100g: 662,
      confidence: "confirmed",
    });
  });

  it("extracts likely macros from Russian description text", () => {
    const nutrition = nutritionFromRussianText(
      "Пищевая ценность на 100 г: белки — 12,6 г, жиры — 2,2 г, углеводы — 68 г. Энергетическая ценность: 308 ккал.",
    );
    expect(nutrition.proteinPer100g).toBe(12.6);
    expect(nutrition.carbsPer100g).toBe(68);
    expect(nutrition.confidence).toBe("likely");
  });

  it("does not confirm partial 5ka macros", () => {
    const nutrition = nutritionFrom5kaNutrients([{ value: "3.0", text: "белки" }]);
    expect(nutrition.proteinPer100g).toBe(3);
    expect(nutrition.confidence).toBe("likely");
  });

  it("marks conflicting merges as conflict", () => {
    const merged = mergeNutrition(
      {
        proteinPer100g: 3,
        fatPer100g: 2,
        carbsPer100g: 4,
        kcalPer100g: 50,
        confidence: "confirmed",
        source: "a",
      },
      {
        proteinPer100g: 9,
        fatPer100g: 2,
        carbsPer100g: 4,
        kcalPer100g: 50,
        confidence: "confirmed",
        source: "b",
      },
    );
    expect(merged.confidence).toBe("conflict");
  });
});

describe("product normalization", () => {
  it("keeps duplicate observations on the same canonical key", () => {
    const raw = makeRaw("1");
    const a = buildNormalizedProduct({
      rawSnapshot: raw,
      name: "Творог Домик 5% 180 г",
      brand: "Домик",
      packageText: "180 г",
      ingredientsText: "Молоко, закваска.",
      retailerName: "METRO",
    });
    const b = buildNormalizedProduct({
      rawSnapshot: makeRaw("2"),
      name: "Творог Домик 5% 180 г",
      brand: "Домик",
      packageText: "180 г",
      ingredientsText: "Молоко, закваска.",
      retailerName: "Пятёрочка",
    });
    expect(a.canonicalKey).toBe(b.canonicalKey);
  });
});

function makeRaw(sourceProductId: string): RawProductSnapshotInput {
  return {
    source: "test",
    retailerCode: "metro",
    sourceProductId,
    sourceUrl: null,
    cityId: "moscow",
    referenceStoreCode: "test",
    payload: {},
    fetchedAt: new Date("2026-05-04T00:00:00Z"),
  };
}
