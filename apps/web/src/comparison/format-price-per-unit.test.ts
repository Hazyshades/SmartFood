import { describe, expect, it } from "vitest";
import { formatPricePerUnit } from "./format-price-per-unit.js";

describe("formatPricePerUnit", () => {
  it("formats each normalized unit base", () => {
    expect(formatPricePerUnit({ value: 49.99, base: "per100g" })).toBe("49.99 ₽/100 г");
    expect(formatPricePerUnit({ value: 12.5, base: "per100ml" })).toBe("12.5 ₽/100 мл");
    expect(formatPricePerUnit({ value: 12, base: "perPiece" })).toBe("12 ₽/шт");
  });

  it("uses a clear label when normalization cannot produce a unit price", () => {
    expect(formatPricePerUnit(null)).toBe("нет данных");
  });
});
