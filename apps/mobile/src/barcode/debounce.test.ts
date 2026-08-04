import { describe, expect, it } from "vitest";
import { createBarcodeDebouncer } from "./debounce.js";

describe("createBarcodeDebouncer", () => {
  it("accepts the first scan and rejects the immediate duplicate", () => {
    let time = 1_000;
    const debouncer = createBarcodeDebouncer({ windowMs: 1500, now: () => time });
    expect(debouncer.accept("4600000000001")).toBe(true);
    time = 1_500;
    expect(debouncer.accept("4600000000001")).toBe(false);
  });

  it("accepts the duplicate again after the window elapses", () => {
    let time = 1_000;
    const debouncer = createBarcodeDebouncer({ windowMs: 1500, now: () => time });
    expect(debouncer.accept("4600000000001")).toBe(true);
    time = 3_000;
    expect(debouncer.accept("4600000000001")).toBe(true);
  });

  it("accepts a different code immediately", () => {
    let time = 1_000;
    const debouncer = createBarcodeDebouncer({ windowMs: 1500, now: () => time });
    expect(debouncer.accept("4600000000001")).toBe(true);
    time = 1_100;
    expect(debouncer.accept("4600000000002")).toBe(true);
  });

  it("reset lets the same code pass again", () => {
    let time = 1_000;
    const debouncer = createBarcodeDebouncer({ windowMs: 1500, now: () => time });
    debouncer.accept("4600000000001");
    debouncer.reset();
    expect(debouncer.accept("4600000000001")).toBe(true);
  });
});
