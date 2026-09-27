import { describe, expect, it } from "vitest";
import { createRequestGuard, isDebounceElapsed, SEARCH_DEBOUNCE_MS } from "./request-guard.js";

describe("createRequestGuard", () => {
  it("treats only the newest request as current", () => {
    const guard = createRequestGuard();

    const first = guard.next();
    const second = guard.next();

    expect(guard.isCurrent(first)).toBe(false);
    expect(guard.isCurrent(second)).toBe(true);
  });

  it("lets the newest response win when requests resolve out of order", () => {
    const guard = createRequestGuard();
    const applied: string[] = [];

    const slow = guard.next();
    const fast = guard.next();

    // The newer request resolves first, then the older one lands late.
    if (guard.isCurrent(fast)) applied.push("fast");
    if (guard.isCurrent(slow)) applied.push("slow");

    expect(applied).toEqual(["fast"]);
  });

  it("keeps a request current when no newer one has started", () => {
    const guard = createRequestGuard();
    const token = guard.next();

    expect(guard.isCurrent(token)).toBe(true);
  });
});

describe("isDebounceElapsed", () => {
  it("holds a term back until the window has passed", () => {
    const changedAt = 1_000;

    expect(isDebounceElapsed(changedAt, changedAt + SEARCH_DEBOUNCE_MS - 1, SEARCH_DEBOUNCE_MS)).toBe(false);
    expect(isDebounceElapsed(changedAt, changedAt + SEARCH_DEBOUNCE_MS, SEARCH_DEBOUNCE_MS)).toBe(true);
  });
});
