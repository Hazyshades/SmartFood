import { describe, expect, it } from "vitest";
import { computePricePerUnit } from "../pricing/price-per-unit.js";

describe("computePricePerUnit", () => {
  it("normalizes grams to price per 100 g", () => {
    expect(computePricePerUnit(89.99, "180 г")).toEqual({ value: 49.99, base: "per100g" });
  });

  it("normalizes kilograms with a decimal comma", () => {
    expect(computePricePerUnit(599, "1,5 кг")).toEqual({ value: 39.93, base: "per100g" });
  });

  it("normalizes volume units", () => {
    expect(computePricePerUnit(89, "930 мл")).toEqual({ value: 9.57, base: "per100ml" });
    expect(computePricePerUnit(120, "1 л")).toEqual({ value: 12, base: "per100ml" });
  });

  it("normalizes piece counts", () => {
    expect(computePricePerUnit(120, "10 шт")).toEqual({ value: 12, base: "perPiece" });
  });

  it("is case-insensitive and tolerates trailing punctuation", () => {
    expect(computePricePerUnit(50, "200 Г.")).toEqual({ value: 25, base: "per100g" });
  });

  it("returns null for missing or unparsable package text", () => {
    expect(computePricePerUnit(100, null)).toBeNull();
    expect(computePricePerUnit(100, "")).toBeNull();
    expect(computePricePerUnit(100, "большая упаковка")).toBeNull();
  });

  it("returns null for zero quantity and non-positive price", () => {
    expect(computePricePerUnit(100, "0 г")).toBeNull();
    expect(computePricePerUnit(0, "180 г")).toBeNull();
    expect(computePricePerUnit(null, "180 г")).toBeNull();
  });

  it("does not match unit fragments inside longer words", () => {
    expect(computePricePerUnit(100, "10 штрих")).toBeNull();
  });
});
