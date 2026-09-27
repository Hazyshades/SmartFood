import { Prisma, type PrismaClient } from "@prisma/client";
import type { NormalizedProductInput } from "@smartfood/ingest";
import type { IngestionQualityReportDto, QualityGateStatus } from "@smartfood/shared";
import { evaluateIngestionQuality } from "./quality-report.js";

export type IngestionTrigger = "seed" | "cli";

export interface CatalogIngestionOptions {
  trigger: IngestionTrigger;
  dataRoot: string;
  cityId: string;
}

export interface CatalogIngestionResult {
  runId: string;
  status: "succeeded" | "failed";
  productsUpserted: number;
  offersUpserted: number;
  snapshotsCreated: number;
  qualityGateStatus?: QualityGateStatus;
  qualityReport?: IngestionQualityReportDto;
  errorMessage?: string;
}

type DbClient = PrismaClient | Prisma.TransactionClient;

export async function ingestCatalog(
  prisma: PrismaClient,
  products: NormalizedProductInput[],
  options: CatalogIngestionOptions,
): Promise<CatalogIngestionResult> {
  const run = await prisma.ingestionRun.create({
    data: {
      status: "running",
      trigger: options.trigger,
      dataRoot: options.dataRoot,
      cityId: options.cityId,
    },
  });

  let productsUpserted = 0;
  let offersUpserted = 0;
  let snapshotsCreated = 0;

  try {
    for (const item of products) {
      // Without this, a mid-sequence failure leaves a product with deleted
      // flags and no replacements, and the product silently drops out of the
      // catalogue because the API only surfaces trusted confidence.
      const counts = await prisma.$transaction((tx) => upsertNormalizedProduct(tx, item, run.id));
      productsUpserted += counts.productsUpserted;
      offersUpserted += counts.offersUpserted;
      snapshotsCreated += counts.snapshotsCreated;
    }

    const quality = evaluateIngestionQuality(products, {
      productsUpserted,
      offersUpserted,
      snapshotsCreated,
    });

    await prisma.ingestionRun.update({
      where: { id: run.id },
      data: {
        status: "succeeded",
        finishedAt: new Date(),
        productsUpserted,
        offersUpserted,
        snapshotsCreated,
        qualityGateStatus: quality.qualityGateStatus,
        qualityReport: quality.qualityReport as unknown as Prisma.InputJsonValue,
        errorMessage: null,
      },
    });

    return {
      runId: run.id,
      status: "succeeded",
      productsUpserted,
      offersUpserted,
      snapshotsCreated,
      qualityGateStatus: quality.qualityGateStatus,
      qualityReport: quality.qualityReport,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    const quality = evaluateIngestionQuality(products.slice(0, Math.max(productsUpserted, 0)), {
      productsUpserted,
      offersUpserted,
      snapshotsCreated,
    });
    await prisma.ingestionRun.update({
      where: { id: run.id },
      data: {
        status: "failed",
        finishedAt: new Date(),
        productsUpserted,
        offersUpserted,
        snapshotsCreated,
        qualityGateStatus: productsUpserted > 0 ? quality.qualityGateStatus : "fail",
        qualityReport: {
          ...quality.qualityReport,
          reasons: [...quality.qualityReport.reasons, `run failed: ${errorMessage}`],
        } as Prisma.InputJsonValue,
        errorMessage,
      },
    });

    return {
      runId: run.id,
      status: "failed",
      productsUpserted,
      offersUpserted,
      snapshotsCreated,
      qualityGateStatus: productsUpserted > 0 ? quality.qualityGateStatus : "fail",
      qualityReport: quality.qualityReport,
      errorMessage,
    };
  }
}

async function upsertNormalizedProduct(
  prisma: DbClient,
  item: NormalizedProductInput,
  ingestionRunId: string,
): Promise<{ productsUpserted: number; offersUpserted: number; snapshotsCreated: number }> {
  const product = await prisma.product.upsert({
    where: { canonicalKey: item.canonicalKey },
    create: {
      canonicalKey: item.canonicalKey,
      barcode: item.barcode,
      barcodeSource: item.barcodeSource,
      barcodeConfidence: item.barcodeConfidence,
      name: item.name,
      brand: item.brand,
      packageText: item.packageText,
      imageUrls: item.imageUrls,
      searchText: item.searchText,
    },
    update: {
      // Retailer-provided EAN is authoritative; do NOT downgrade an existing
      // enrichment result to `unknown` when a later run lacks EAN. The triple
      // is written together or not at all, so the row can never claim Open
      // Food Facts provenance for a barcode it no longer has.
      ...(item.barcode
        ? { barcode: item.barcode, barcodeSource: item.barcodeSource, barcodeConfidence: item.barcodeConfidence }
        : {}),
      name: item.name,
      brand: item.brand,
      packageText: item.packageText,
      imageUrls: item.imageUrls,
      searchText: item.searchText,
    },
  });

  await prisma.productSourceLink.upsert({
    where: {
      retailerCode_sourceProductId: {
        retailerCode: item.retailerCode,
        sourceProductId: item.sourceProductId,
      },
    },
    create: {
      productId: product.id,
      retailerCode: item.retailerCode,
      sourceProductId: item.sourceProductId,
      sourceUrl: item.sourceUrl,
    },
    update: {
      productId: product.id,
      sourceUrl: item.sourceUrl,
    },
  });

  await prisma.rawProductSnapshot.create({
    data: {
      source: item.rawSnapshot.source,
      retailerCode: item.rawSnapshot.retailerCode,
      sourceProductId: item.rawSnapshot.sourceProductId,
      sourceUrl: item.rawSnapshot.sourceUrl,
      cityId: item.rawSnapshot.cityId,
      referenceStoreCode: item.rawSnapshot.referenceStoreCode,
      payload: item.rawSnapshot.payload as Prisma.InputJsonValue,
      fetchedAt: item.rawSnapshot.fetchedAt,
      ingestionRunId,
    },
  });

  await prisma.productOffer.upsert({
    where: {
      productId_cityId_retailerCode: {
        productId: product.id,
        cityId: item.offer.cityId,
        retailerCode: item.offer.retailerCode,
      },
    },
    create: {
      productId: product.id,
      cityId: item.offer.cityId,
      retailerCode: item.offer.retailerCode,
      retailerName: item.offer.retailerName,
      referenceStoreCode: item.offer.referenceStoreCode,
      referenceStoreName: item.offer.referenceStoreName,
      priceValue: decimalOrNull(item.offer.priceValue),
      priceCurrency: item.offer.priceCurrency,
      availability: item.offer.availability,
      sourceUrl: item.offer.sourceUrl,
      observedAt: item.offer.observedAt,
      ingestionRunId,
    },
    update: {
      retailerName: item.offer.retailerName,
      referenceStoreCode: item.offer.referenceStoreCode,
      referenceStoreName: item.offer.referenceStoreName,
      priceValue: decimalOrNull(item.offer.priceValue),
      priceCurrency: item.offer.priceCurrency,
      availability: item.offer.availability,
      sourceUrl: item.offer.sourceUrl,
      observedAt: item.offer.observedAt,
      ingestionRunId,
    },
  });

  await prisma.offerObservation.create({
    data: {
      productId: product.id,
      cityId: item.offer.cityId,
      retailerCode: item.offer.retailerCode,
      retailerName: item.offer.retailerName,
      referenceStoreCode: item.offer.referenceStoreCode,
      referenceStoreName: item.offer.referenceStoreName,
      priceValue: decimalOrNull(item.offer.priceValue),
      priceCurrency: item.offer.priceCurrency,
      availability: item.offer.availability,
      sourceUrl: item.offer.sourceUrl,
      observedAt: item.offer.observedAt,
      ingestionRunId,
    },
  });

  await prisma.nutritionFact.upsert({
    where: { productId: product.id },
    create: {
      productId: product.id,
      proteinPer100g: decimalOrNull(item.nutrition.proteinPer100g),
      fatPer100g: decimalOrNull(item.nutrition.fatPer100g),
      carbsPer100g: decimalOrNull(item.nutrition.carbsPer100g),
      kcalPer100g: decimalOrNull(item.nutrition.kcalPer100g),
      confidence: item.nutrition.confidence,
      source: item.nutrition.source,
    },
    update: {
      proteinPer100g: decimalOrNull(item.nutrition.proteinPer100g),
      fatPer100g: decimalOrNull(item.nutrition.fatPer100g),
      carbsPer100g: decimalOrNull(item.nutrition.carbsPer100g),
      kcalPer100g: decimalOrNull(item.nutrition.kcalPer100g),
      confidence: item.nutrition.confidence,
      source: item.nutrition.source,
    },
  });

  if (item.ingredientsText) {
    await prisma.ingredientText.upsert({
      where: { productId: product.id },
      create: {
        productId: product.id,
        rawText: item.ingredientsText,
        confidence: item.ingredientsConfidence,
        source: item.source,
      },
      update: {
        rawText: item.ingredientsText,
        confidence: item.ingredientsConfidence,
        source: item.source,
      },
    });
  }

  await prisma.ingredientFlag.deleteMany({ where: { productId: product.id } });
  if (item.flags.length > 0) {
    await prisma.ingredientFlag.createMany({
      data: item.flags.map((flag) => ({
        productId: product.id,
        flagKey: flag.key,
        value: flag.value,
        confidence: flag.confidence,
        matchedTerms: flag.matchedTerms,
        reason: flag.reason,
      })),
    });
  }

  return {
    productsUpserted: 1,
    offersUpserted: 1,
    snapshotsCreated: 1,
  };
}

function decimalOrNull(value: number | null | undefined): Prisma.Decimal | null {
  return value === null || value === undefined ? null : new Prisma.Decimal(value);
}
