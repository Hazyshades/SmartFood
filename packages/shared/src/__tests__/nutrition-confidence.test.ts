import { describe, expect, it } from "vitest";
import { resolveStructuredNutritionConfidence } from "../index.js";

describe("resolveStructuredNutritionConfidence", () => {
  it("marks partial macros as likely", () => {
    expect(
      resolveStructuredNutritionConfidence({
        proteinPer100g: 3,
        fatPer100g: null,
        carbsPer100g: null,
      }),
    ).toBe("likely");
  });

  it("marks complete macros as confirmed", () => {
    expect(
      resolveStructuredNutritionConfidence({
        proteinPer100g: 3,
        fatPer100g: 2,
        carbsPer100g: 4,
        kcalPer100g: 50,
      }),
    ).toBe("confirmed");
  });

  it("marks empty macros as unknown", () => {
    expect(
      resolveStructuredNutritionConfidence({
        proteinPer100g: null,
        fatPer100g: null,
        carbsPer100g: null,
      }),
    ).toBe("unknown");
  });
});
