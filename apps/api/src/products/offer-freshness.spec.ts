import { describe, expect, it } from "vitest";
import type { ProductOffer } from "@prisma/client";
import { Prisma } from "@prisma/client";
import { resolveOfferFreshness } from "@smartfood/shared";

// Keep the DTO mapping contract covered without booting Nest: freshness is derived from observedAt.
describe("offer freshness mapping", () => {
  it("marks recent offers fresh and old offers stale", () => {
    const now = new Date("2026-07-22T12:00:00.000Z");
    expect(
      resolveOfferFreshness(new Date("2026-07-21T12:00:00.000Z"), {
        now,
        maxAgeHours: 72,
      }),
    ).toBe("fresh");
    expect(
      resolveOfferFreshness(new Date("2026-07-10T12:00:00.000Z"), {
        now,
        maxAgeHours: 72,
      }),
    ).toBe("stale");
  });

  it("returns unknown for invalid timestamps", () => {
    expect(resolveOfferFreshness("not-a-date")).toBe("unknown");
    expect(resolveOfferFreshness(null)).toBe("unknown");
  });

  it("keeps ProductOffer observedAt shape compatible with DTO conversion", () => {
    const offer = {
      retailerCode: "metro",
      retailerName: "METRO",
      cityId: "moscow",
      priceValue: new Prisma.Decimal(10),
      priceCurrency: "RUB",
      availability: "available",
      sourceUrl: null,
      observedAt: new Date("2026-07-21T12:00:00.000Z"),
    } as Pick<ProductOffer, "retailerCode" | "retailerName" | "cityId" | "priceValue" | "priceCurrency" | "availability" | "sourceUrl" | "observedAt">;

    expect(offer.observedAt.toISOString()).toBe("2026-07-21T12:00:00.000Z");
    expect(resolveOfferFreshness(offer.observedAt, { now: new Date("2026-07-22T12:00:00.000Z"), maxAgeHours: 72 })).toBe("fresh");
  });
});
