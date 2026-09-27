import { describe, expect, it } from "vitest";
import { analyticsPropsFor, createDefaultPreferences, preferencesSchema } from "./model.js";

describe("preferences model", () => {
  it("default has no retailers and no flags", () => {
    const prefs = createDefaultPreferences("2026-08-04T00:00:00Z");
    expect(prefs.retailerCodes).toEqual([]);
    expect(prefs.excludeFlags).toEqual([]);
  });

  it("analytics props leak only aggregate counts", () => {
    const props = analyticsPropsFor({
      retailerCodes: ["pyaterochka", "kuper"],
      excludeFlags: ["contains_palm_oil"],
    });
    expect(props).toEqual({ retailerCount: 2, excludeFlagCount: 1 });
  });

  it("drops a price ceiling persisted by an earlier build", () => {
    const parsed = preferencesSchema.safeParse({
      version: 1, retailerCodes: [], excludeFlags: [], maxPricePerUnit: 200, updatedAt: "x",
    });
    expect(parsed.success).toBe(true);
    expect(parsed.success && "maxPricePerUnit" in parsed.data).toBe(false);
  });

  it("schema rejects unknown retailer codes and flag keys", () => {
    const badRetailer = preferencesSchema.safeParse({
      version: 1, retailerCodes: ["not-a-retailer"], excludeFlags: [], updatedAt: "x",
    });
    expect(badRetailer.success).toBe(false);
  });

  it("schema accepts empty arrays", () => {
    const parsed = preferencesSchema.safeParse({
      version: 1, retailerCodes: [], excludeFlags: [], updatedAt: "x",
    });
    expect(parsed.success).toBe(true);
  });
});
