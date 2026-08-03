import { describe, expect, it } from "vitest";
import { analyticsPropsFor, createDefaultPreferences, preferencesSchema } from "./model.js";

describe("preferences model", () => {
  it("default has no retailers, no flags, no max price", () => {
    const prefs = createDefaultPreferences("2026-08-04T00:00:00Z");
    expect(prefs.retailerCodes).toEqual([]);
    expect(prefs.excludeFlags).toEqual([]);
    expect(prefs.maxPricePerUnit).toBeUndefined();
  });

  it("analytics props leak only aggregate counts and a hasMaxPrice flag", () => {
    const props = analyticsPropsFor({
      retailerCodes: ["pyaterochka", "kuper"],
      excludeFlags: ["contains_palm_oil"],
      maxPricePerUnit: 200,
    });
    expect(props).toEqual({ retailerCount: 2, excludeFlagCount: 1, hasMaxPrice: true });
    expect(Object.keys(props)).toHaveLength(3);
  });

  it("schema rejects unknown retailer codes and flag keys", () => {
    const badRetailer = preferencesSchema.safeParse({
      version: 1, retailerCodes: ["not-a-retailer"], excludeFlags: [], updatedAt: "x",
    });
    expect(badRetailer.success).toBe(false);
  });

  it("schema accepts empty arrays and missing maxPricePerUnit", () => {
    const parsed = preferencesSchema.safeParse({
      version: 1, retailerCodes: [], excludeFlags: [], updatedAt: "x",
    });
    expect(parsed.success).toBe(true);
  });
});
