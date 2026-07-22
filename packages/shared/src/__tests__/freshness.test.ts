import { describe, expect, it } from "vitest";
import { DEFAULT_OFFER_FRESHNESS_MAX_AGE_HOURS, resolveOfferFreshness } from "../index.js";

describe("resolveOfferFreshness", () => {
  const now = new Date("2026-07-22T12:00:00.000Z");

  it("uses the default 72h window", () => {
    expect(DEFAULT_OFFER_FRESHNESS_MAX_AGE_HOURS).toBe(72);
    expect(resolveOfferFreshness("2026-07-20T12:00:00.000Z", { now })).toBe("fresh");
    expect(resolveOfferFreshness("2026-07-18T11:00:00.000Z", { now })).toBe("stale");
  });
});
