import { Inject, Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  DEFAULT_OFFER_FRESHNESS_MAX_AGE_HOURS,
  resolveOfferFreshness,
  type DataHealthReportDto,
  type DataHealthRetailerDto,
  type DataHealthRunDto,
  type IngestionQualityReportDto,
  type QualityGateStatus,
  type RetailerCode,
} from "@smartfood/shared";
import { PrismaService } from "../prisma/prisma.service.js";

interface RetailerRow {
  retailerName: string;
  offerCount: number;
  freshOfferCount: number;
  staleOfferCount: number;
  unknownFreshnessCount: number;
  withIngredients: number;
  withNutrition: number;
  withConfirmedNutrition: number;
  withBarcode: number;
  withConfirmedBarcode: number;
}

@Injectable()
export class DataHealthService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async getReport(cityId: string): Promise<DataHealthReportDto> {
    const maxAgeHours = Number(process.env.OFFER_FRESHNESS_MAX_AGE_HOURS ?? DEFAULT_OFFER_FRESHNESS_MAX_AGE_HOURS);
    const freshnessMaxAgeHours = Number.isFinite(maxAgeHours) && maxAgeHours >= 0 ? maxAgeHours : DEFAULT_OFFER_FRESHNESS_MAX_AGE_HOURS;
    const now = new Date();

    const [retailers, offers, runs] = await Promise.all([
      this.prisma.retailer.findMany({ orderBy: { name: "asc" } }),
      this.prisma.productOffer.findMany({
        where: { cityId },
        include: {
          product: {
            select: {
              barcode: true,
              barcodeConfidence: true,
              ingredients: true,
              nutrition: true,
            },
          },
        },
      }),
      this.prisma.ingestionRun.findMany({
        where: { cityId },
        orderBy: { startedAt: "desc" },
        take: 10,
      }),
    ]);

    const overall = {
      offerCount: 0,
      freshOfferCount: 0,
      staleOfferCount: 0,
      unknownFreshnessCount: 0,
      withIngredients: 0,
      withNutrition: 0,
      withConfirmedNutrition: 0,
      withBarcode: 0,
      withConfirmedBarcode: 0,
    };

    const byRetailer = new Map<string, RetailerRow>();
    for (const retailer of retailers) {
      byRetailer.set(retailer.code, emptyRetailerRow(retailer.name));
    }

    for (const offer of offers) {
      let row = byRetailer.get(offer.retailerCode);
      if (!row) {
        row = emptyRetailerRow(offer.retailerName);
        byRetailer.set(offer.retailerCode, row);
      }

      const freshness = resolveOfferFreshness(offer.observedAt, { now, maxAgeHours: freshnessMaxAgeHours });
      row.offerCount += 1;
      overall.offerCount += 1;
      if (freshness === "fresh") {
        row.freshOfferCount += 1;
        overall.freshOfferCount += 1;
      } else if (freshness === "stale") {
        row.staleOfferCount += 1;
        overall.staleOfferCount += 1;
      } else {
        row.unknownFreshnessCount += 1;
        overall.unknownFreshnessCount += 1;
      }

      if (offer.product.ingredients?.rawText?.trim()) {
        row.withIngredients += 1;
        overall.withIngredients += 1;
      }
      if (offer.product.nutrition && hasAnyNutrition(offer.product.nutrition)) {
        row.withNutrition += 1;
        overall.withNutrition += 1;
      }
      if (offer.product.nutrition?.confidence === "confirmed") {
        row.withConfirmedNutrition += 1;
        overall.withConfirmedNutrition += 1;
      }
      if (offer.product.barcode) {
        row.withBarcode += 1;
        overall.withBarcode += 1;
        if (offer.product.barcodeConfidence === "confirmed") {
          row.withConfirmedBarcode += 1;
          overall.withConfirmedBarcode += 1;
        }
      }
    }

    const retailerDtos: DataHealthRetailerDto[] = [...byRetailer.entries()].map(([code, row]) => ({
      retailerCode: code as RetailerCode,
      retailerName: row.retailerName,
      offerCount: row.offerCount,
      freshOfferCount: row.freshOfferCount,
      staleOfferCount: row.staleOfferCount,
      unknownFreshnessCount: row.unknownFreshnessCount,
      ingredientsCoverage: ratio(row.withIngredients, row.offerCount),
      nutritionCoverage: ratio(row.withNutrition, row.offerCount),
      confirmedNutritionCoverage: ratio(row.withConfirmedNutrition, row.offerCount),
      barcodeCoverage: ratio(row.withBarcode, row.offerCount),
      confirmedBarcodeCoverage: ratio(row.withConfirmedBarcode, row.offerCount),
    }));

    const latestRuns: DataHealthRunDto[] = runs.map((run) => ({
      id: run.id,
      status: run.status,
      trigger: run.trigger,
      cityId: run.cityId,
      startedAt: run.startedAt.toISOString(),
      finishedAt: run.finishedAt?.toISOString() ?? null,
      productsUpserted: run.productsUpserted,
      offersUpserted: run.offersUpserted,
      snapshotsCreated: run.snapshotsCreated,
      qualityGateStatus: (run.qualityGateStatus as QualityGateStatus | null) ?? null,
      qualityReport: parseQualityReport(run.qualityReport),
      errorMessage: run.errorMessage,
    }));

    return {
      cityId,
      generatedAt: now.toISOString(),
      freshnessMaxAgeHours,
      overall: {
        offerCount: overall.offerCount,
        freshOfferCount: overall.freshOfferCount,
        staleOfferCount: overall.staleOfferCount,
        unknownFreshnessCount: overall.unknownFreshnessCount,
        ingredientsCoverage: ratio(overall.withIngredients, overall.offerCount),
        nutritionCoverage: ratio(overall.withNutrition, overall.offerCount),
        confirmedNutritionCoverage: ratio(overall.withConfirmedNutrition, overall.offerCount),
        barcodeCoverage: ratio(overall.withBarcode, overall.offerCount),
        confirmedBarcodeCoverage: ratio(overall.withConfirmedBarcode, overall.offerCount),
      },
      retailers: retailerDtos,
      latestRuns,
    };
  }
}

function emptyRetailerRow(retailerName: string): RetailerRow {
  return {
    retailerName,
    offerCount: 0,
    freshOfferCount: 0,
    staleOfferCount: 0,
    unknownFreshnessCount: 0,
    withIngredients: 0,
    withNutrition: 0,
    withConfirmedNutrition: 0,
    withBarcode: 0,
    withConfirmedBarcode: 0,
  };
}

function ratio(part: number, whole: number): number {
  return whole > 0 ? part / whole : 0;
}

function hasAnyNutrition(nutrition: {
  proteinPer100g: Prisma.Decimal | null;
  fatPer100g: Prisma.Decimal | null;
  carbsPer100g: Prisma.Decimal | null;
  kcalPer100g: Prisma.Decimal | null;
}): boolean {
  return [nutrition.proteinPer100g, nutrition.fatPer100g, nutrition.carbsPer100g, nutrition.kcalPer100g].some((value) => value != null);
}

function parseQualityReport(value: Prisma.JsonValue | null): IngestionQualityReportDto | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const report = value as Record<string, unknown>;
  if (typeof report.productCount !== "number" || typeof report.ingredientsCoverage !== "number") {
    return null;
  }
  return value as unknown as IngestionQualityReportDto;
}
