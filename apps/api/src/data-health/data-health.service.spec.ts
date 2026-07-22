import { afterEach, describe, expect, it, vi } from "vitest";
import { DataHealthService } from "./data-health.service.js";

describe("DataHealthService", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("aggregates freshness and coverage by retailer", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-22T12:00:00.000Z"));

    const prisma = {
      retailer: {
        findMany: async () => [
          { code: "metro", name: "METRO" },
          { code: "pyaterochka", name: "Пятёрочка" },
        ],
      },
      productOffer: {
        findMany: async () => [
          {
            retailerCode: "metro",
            retailerName: "METRO",
            observedAt: new Date("2026-07-22T10:00:00.000Z"),
            product: {
              ingredients: { rawText: "молоко" },
              nutrition: {
                proteinPer100g: 3,
                fatPer100g: 2,
                carbsPer100g: 4,
                kcalPer100g: 50,
                confidence: "confirmed",
              },
            },
          },
          {
            retailerCode: "metro",
            retailerName: "METRO",
            observedAt: new Date("2026-01-01T00:00:00.000Z"),
            product: {
              ingredients: null,
              nutrition: {
                proteinPer100g: 1,
                fatPer100g: null,
                carbsPer100g: null,
                kcalPer100g: null,
                confidence: "likely",
              },
            },
          },
        ],
      },
      ingestionRun: {
        findMany: async () => [
          {
            id: "run_1",
            status: "succeeded",
            trigger: "cli",
            cityId: "moscow",
            startedAt: new Date("2026-07-22T12:00:00.000Z"),
            finishedAt: new Date("2026-07-22T12:00:00.000Z"),
            productsUpserted: 2,
            offersUpserted: 2,
            snapshotsCreated: 2,
            qualityGateStatus: "pass",
            qualityReport: {
              productCount: 2,
              offerCount: 2,
              snapshotCount: 2,
              uniqueCanonicalKeys: 2,
              duplicateCanonicalKeys: 0,
              ingredientsCoverage: 0.5,
              nutritionCoverage: 1,
              completeNutritionCoverage: 0.5,
              confirmedNutritionCoverage: 0.5,
              thresholds: { ingredientsCoverageWarn: 0.5, nutritionCoverageWarn: 0.3 },
              reasons: ["coverage thresholds satisfied"],
            },
            errorMessage: null,
          },
        ],
      },
    };

    const service = new DataHealthService(prisma as any);
    const report = await service.getReport("moscow");
    expect(report.cityId).toBe("moscow");
    expect(report.overall.offerCount).toBe(2);
    expect(report.overall.freshOfferCount).toBe(1);
    expect(report.overall.staleOfferCount).toBe(1);
    expect(report.overall.ingredientsCoverage).toBe(0.5);
    expect(report.retailers.find((row) => row.retailerCode === "metro")?.offerCount).toBe(2);
    expect(report.latestRuns[0]?.qualityGateStatus).toBe("pass");
  });
});
