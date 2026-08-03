import { afterEach, describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service.js";
import { DataHealthService } from "./data-health.service.js";

describe("DataHealthService", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("aggregates freshness, coverage, and barcode presence by retailer", async () => {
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
              barcode: "4600000000001",
              barcodeConfidence: "confirmed",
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
              barcode: "4600000000002",
              barcodeConfidence: "likely",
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
          {
            retailerCode: "kuper",
            retailerName: "Kuper",
            observedAt: new Date("2026-07-22T11:00:00.000Z"),
            product: {
              barcode: null,
              barcodeConfidence: "unknown",
              ingredients: null,
              nutrition: null,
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
            productsUpserted: 3,
            offersUpserted: 3,
            snapshotsCreated: 3,
            qualityGateStatus: "pass",
            qualityReport: {
              productCount: 3,
              offerCount: 3,
              snapshotCount: 3,
              uniqueCanonicalKeys: 3,
              duplicateCanonicalKeys: 0,
              ingredientsCoverage: 0.33,
              nutritionCoverage: 0.66,
              completeNutritionCoverage: 0.33,
              confirmedNutritionCoverage: 0.33,
              thresholds: { ingredientsCoverageWarn: 0.5, nutritionCoverageWarn: 0.3 },
              reasons: ["coverage thresholds satisfied"],
            },
            errorMessage: null,
          },
        ],
      },
    };

    const service = new DataHealthService(prisma as unknown as PrismaService);
    const report = await service.getReport("moscow");
    expect(report.cityId).toBe("moscow");
    expect(report.overall.offerCount).toBe(3);
    expect(report.overall.freshOfferCount).toBe(2);
    expect(report.overall.staleOfferCount).toBe(1);
    expect(report.overall.ingredientsCoverage).toBeCloseTo(1 / 3, 3);
    expect(report.overall.barcodeCoverage).toBeCloseTo(2 / 3, 3);
    expect(report.overall.confirmedBarcodeCoverage).toBeCloseTo(1 / 3, 3);

    const metro = report.retailers.find((row) => row.retailerCode === "metro");
    expect(metro?.offerCount).toBe(2);
    expect(metro?.barcodeCoverage).toBe(1);
    expect(metro?.confirmedBarcodeCoverage).toBe(0.5);

    // Pyaterochka has zero offers — coverage must be a real 0, not NaN.
    const py = report.retailers.find((row) => row.retailerCode === "pyaterochka");
    expect(py?.offerCount).toBe(0);
    expect(py?.barcodeCoverage).toBe(0);
    expect(py?.confirmedBarcodeCoverage).toBe(0);

    expect(report.latestRuns[0]?.qualityGateStatus).toBe("pass");
  });
});
