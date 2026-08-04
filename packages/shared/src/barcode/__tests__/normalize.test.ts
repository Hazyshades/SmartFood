import { describe, expect, it } from "vitest";
import { normalizeBarcode } from "../normalize.js";

describe("normalizeBarcode", () => {
  it("keeps 13-digit EAN as is", () => {
    expect(normalizeBarcode("4600000000001")).toBe("4600000000001");
  });

  it("accepts EAN-8, UPC-12, ITF-14", () => {
    expect(normalizeBarcode("12345670")).toBe("12345670");
    expect(normalizeBarcode("012345678905")).toBe("012345678905");
    expect(normalizeBarcode("12345678901231")).toBe("12345678901231");
  });

  it("strips whitespace and dashes", () => {
    expect(normalizeBarcode("  4600-0000-000-01  ")).toBe("4600000000001");
  });

  it("rejects non-digit input", () => {
    expect(normalizeBarcode("ABC-123")).toBeNull();
    expect(normalizeBarcode("46000000000O1")).toBeNull();
  });

  it("rejects unsupported lengths", () => {
    expect(normalizeBarcode("1")).toBeNull();
    expect(normalizeBarcode("1234567")).toBeNull();
    expect(normalizeBarcode("12345678901")).toBeNull();
    expect(normalizeBarcode("123456789012345")).toBeNull();
  });

  it("rejects null-ish input", () => {
    expect(normalizeBarcode(null)).toBeNull();
    expect(normalizeBarcode(undefined)).toBeNull();
    expect(normalizeBarcode("")).toBeNull();
    expect(normalizeBarcode("   ")).toBeNull();
  });
});
