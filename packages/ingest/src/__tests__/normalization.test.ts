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

  it("treats a placeholder composition as no data, not as a clean bill of health", () => {
    for (const placeholder of ["-", "нет данных", "по запросу", "состав не указан", "н/д"]) {
      const flags = deriveIngredientFlags({ ingredientsText: placeholder, marketingText: null });
      expect(flags.find((x) => x.key === "contains_palm_oil")).toMatchObject({
        value: null,
        confidence: "unknown",
      });
    }
  });

  it("does not read a negative claim as the substance it denies", () => {
    const gluten = deriveIngredientFlags({ ingredientsText: null, marketingText: "Продукт без глютена" });
    expect(gluten.find((x) => x.key === "contains_gluten")).toMatchObject({
      value: false,
      confidence: "likely",
    });

    const sugar = deriveIngredientFlags({ ingredientsText: null, marketingText: "Sugar free granola" });
    expect(sugar.find((x) => x.key === "contains_added_sugar")).toMatchObject({
      value: false,
      confidence: "likely",
    });
  });

  it("still flags a real composition that merely claims to be free of it", () => {
    const flags = deriveIngredientFlags({
      ingredientsText: "Пшеничная мука, сахар, вода",
      marketingText: "Без глютена",
    });
    expect(flags.find((x) => x.key === "contains_gluten")).toMatchObject({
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

  it("drops an energy value that contradicts its own macros", () => {
    // The checked-in 5ka export carries this shape across unrelated products:
    // protein/carbs/energy frozen at 0.5 / 0.8 / 650 while only fat varies.
    const nutrition = nutritionFrom5kaNutrients([
      { value: "0.5", text: "белки" },
      { value: "3.2", text: "жиры" },
      { value: "0.8", text: "углеводы" },
      { value: "650", text: "ккал" },
    ]);
    expect(nutrition.proteinPer100g).toBe(0.5);
    expect(nutrition.fatPer100g).toBe(3.2);
    expect(nutrition.kcalPer100g).toBeNull();
    expect(nutrition.confidence).toBe("conflict");
  });

  it("keeps an energy value that agrees with its macros", () => {
    const nutrition = nutritionFrom5kaNutrients([
      { value: "0.5", text: "белки" },
      { value: "72.5", text: "жиры" },
      { value: "0.8", text: "углеводы" },
      { value: "650", text: "ккал" },
    ]);
    expect(nutrition.kcalPer100g).toBe(650);
    expect(nutrition.confidence).toBe("confirmed");
  });

  it("does not cross-check energy when any macro is missing", () => {
    const nutrition = nutritionFrom5kaNutrients([
      { value: "0.5", text: "белки" },
      { value: "72.5", text: "жиры" },
      { value: "650", text: "ккал" },
    ]);
    expect(nutrition.kcalPer100g).toBe(650);
    expect(nutrition.confidence).toBe("likely");
  });

  it("rejects out-of-range macros from the structured source instead of confirming them", () => {
    const nutrients = (protein: string, kcal: string) => [
      { value: protein, text: "белки" },
      { value: "10", text: "жиры" },
      { value: "20", text: "углеводы" },
      { value: kcal, text: "ккал" },
    ];

    expect(nutritionFrom5kaNutrients(nutrients("-50", "300")).proteinPer100g).toBeNull();
    expect(nutritionFrom5kaNutrients(nutrients("99999", "300")).proteinPer100g).toBeNull();
    expect(nutritionFrom5kaNutrients(nutrients("10", "999999")).kcalPer100g).toBeNull();
    expect(nutritionFrom5kaNutrients(nutrients("-50", "300")).confidence).not.toBe("confirmed");
  });

  it("does not read a negative macro as a positive one", () => {
    expect(nutritionFromRussianText("Белки -50 г, жиры 10 г").proteinPer100g).toBeNull();
    expect(nutritionFromRussianText("Белки 99999 г, жиры 10 г").proteinPer100g).toBeNull();
    expect(nutritionFromRussianText("Калорийность -300 ккал").kcalPer100g).toBeNull();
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

  it("drops an unusable barcode so it cannot collide in the unique column", () => {
    for (const barcode of ["", "   ", "abc123"]) {
      const product = buildNormalizedProduct({
        rawSnapshot: makeRaw(barcode),
        name: "Овсянка 500 г",
        brand: "Бренд",
        packageText: "500 г",
        barcode,
        retailerName: "METRO",
      });
      expect(product.barcode).toBeNull();
      expect(product.barcodeSource).toBeNull();
      expect(product.barcodeConfidence).toBe("unknown");
      expect(product.canonicalKey.startsWith("name:")).toBe(true);
    }
  });

  it("keeps a well-formed barcode from a padded source value", () => {
    const product = buildNormalizedProduct({
      rawSnapshot: makeRaw("ean"),
      name: "Молоко 3.2% 930 мл",
      brand: "Бренд",
      barcode: " 4601234567890 ",
      retailerName: "METRO",
    });
    expect(product.barcode).toBe("4601234567890");
    expect(product.barcodeConfidence).toBe("confirmed");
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
