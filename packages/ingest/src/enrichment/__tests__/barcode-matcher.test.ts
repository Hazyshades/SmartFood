import { describe, expect, it } from "vitest";
import { matchBarcodeCandidates, scoreCandidate, tokenize } from "../barcode-matcher.js";
import type { BarcodeCandidate, CatalogProductSignature } from "../barcode-matcher.js";

const product: CatalogProductSignature = {
  productId: "p1",
  name: "Молоко ультрапастеризованное 3,2%",
  brand: "Простоквашино",
  packageText: "950 мл",
};

describe("tokenize", () => {
  it("lowercases, splits on punctuation and drops short tokens", () => {
    const tokens = tokenize("Молоко, 3,2% — 950 мл");
    expect([...tokens]).toEqual(expect.arrayContaining(["молоко", "950", "мл"]));
    expect([...tokens]).not.toContain("");
  });

  it("returns empty for null and empty input", () => {
    expect(tokenize(null).size).toBe(0);
    expect(tokenize("").size).toBe(0);
  });
});

describe("scoreCandidate", () => {
  it("gives a high score for near-identical name, brand and package", () => {
    const candidate: BarcodeCandidate = {
      barcode: "4600000000001",
      name: "Молоко ультрапастеризованное 3,2%",
      brand: "Простоквашино",
      packageText: "950 мл",
    };
    expect(scoreCandidate(product, candidate)).toBeGreaterThanOrEqual(0.9);
  });

  it("drops to a low score for unrelated product", () => {
    const candidate: BarcodeCandidate = {
      barcode: "4600000000002",
      name: "Кефир нежирный 1%",
      brand: "Другой Бренд",
      packageText: "500 мл",
    };
    expect(scoreCandidate(product, candidate)).toBeLessThan(0.3);
  });
});

describe("matchBarcodeCandidates", () => {
  it("returns the best candidate when the score exceeds thresholds", () => {
    const result = matchBarcodeCandidates(product, [
      { barcode: "4600000000001", name: "Молоко ультрапастеризованное 3,2%", brand: "Простоквашино", packageText: "950 мл" },
      { barcode: "4600000000002", name: "Кефир нежирный 1%", brand: "Другой Бренд", packageText: "500 мл" },
    ]);
    expect(result).not.toBeNull();
    expect(result?.barcode).toBe("4600000000001");
    expect(result?.score).toBeGreaterThanOrEqual(0.6);
  });

  it("returns null when no candidate clears the score threshold", () => {
    const result = matchBarcodeCandidates(product, [
      { barcode: "9999999999991", name: "Огурцы соленые 500 г", brand: "Иной", packageText: "500 г" },
    ]);
    expect(result).toBeNull();
  });

  it("returns null when the top two candidates are within the delta", () => {
    const result = matchBarcodeCandidates(product, [
      { barcode: "4600000000001", name: "Молоко ультрапастеризованное 3,2%", brand: "Простоквашино", packageText: "950 мл" },
      { barcode: "4600000000002", name: "Молоко ультрапастеризованное 3,2%", brand: "Простоквашино", packageText: "950 мл" },
    ]);
    expect(result).toBeNull();
  });

  it("returns null on empty candidates", () => {
    expect(matchBarcodeCandidates(product, [])).toBeNull();
  });

  it("is deterministic for repeated calls with the same input", () => {
    const candidates: BarcodeCandidate[] = [
      { barcode: "4600000000001", name: "Молоко ультрапастеризованное 3,2%", brand: "Простоквашино", packageText: "950 мл" },
      { barcode: "4600000000002", name: "Кефир нежирный 1%", brand: "Другой Бренд", packageText: "500 мл" },
    ];
    const first = matchBarcodeCandidates(product, candidates);
    const second = matchBarcodeCandidates(product, candidates);
    expect(first).toEqual(second);
  });

  it("honours custom minScore that raises the bar", () => {
    const candidates: BarcodeCandidate[] = [
      { barcode: "4600000000001", name: "Молоко ультрапастеризованное 3,2%", brand: null, packageText: "950 мл" },
    ];
    const relaxed = matchBarcodeCandidates(product, candidates);
    expect(relaxed).not.toBeNull();
    const strict = matchBarcodeCandidates(product, candidates, { minScore: 0.99 });
    expect(strict).toBeNull();
  });
});
