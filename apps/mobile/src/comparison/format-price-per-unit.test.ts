import { describe, expect, it } from "vitest";
import { formatPricePerUnit } from "./format-price-per-unit.js";

describe("formatPricePerUnit", () => {
  it("formats price bases with the shared display semantics", () => {
    expect(formatPricePerUnit({ value: 49.99, base: "per100g" })).toBe("49.99 ₽/100 г");
    expect(formatPricePerUnit({ value: 12, base: "perPiece" })).toBe("12 ₽/шт");
    expect(formatPricePerUnit({ value: 12.5, base: "per100ml" })).toBe("12.5 ₽/100 мл");
  });

  it("shows an em dash for unavailable comparison data", () => {
    expect(formatPricePerUnit(null)).toBe("—");
  });
});
