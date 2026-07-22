import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createDefaultAdapters, loadNormalizedProducts, type CityContext } from "@smartfood/ingest";
import type { PrismaClient } from "@prisma/client";
import { ingestCatalog, type CatalogIngestionResult, type IngestionTrigger } from "./catalog-writer.js";

const moduleDir = dirname(fileURLToPath(import.meta.url));

export const defaultCatalogCity: CityContext = {
  cityId: "moscow",
  cityName: "Москва",
  referenceStoreCode: "moscow-reference",
  referenceStoreName: "Reference store, Moscow",
};

export function resolveCatalogDataRoot(explicitRoot?: string): string {
  if (explicitRoot && explicitRoot.trim()) {
    return resolve(explicitRoot);
  }
  if (process.env.SMARTFOOD_DATA_ROOT?.trim()) {
    return resolve(process.env.SMARTFOOD_DATA_ROOT);
  }
  // apps/api/src/ingestion -> repository root
  return resolve(moduleDir, "..", "..", "..", "..");
}

export async function loadDefaultCatalogProducts(dataRoot: string = resolveCatalogDataRoot()) {
  return loadNormalizedProducts(createDefaultAdapters(dataRoot), defaultCatalogCity);
}

export async function ingestDefaultCatalog(
  prisma: PrismaClient,
  options: { trigger: IngestionTrigger; dataRoot?: string },
): Promise<{ dataRoot: string; products: number; result: CatalogIngestionResult }> {
  const dataRoot = resolveCatalogDataRoot(options.dataRoot);
  const products = await loadDefaultCatalogProducts(dataRoot);
  const result = await ingestCatalog(prisma, products, {
    trigger: options.trigger,
    dataRoot,
    cityId: defaultCatalogCity.cityId,
  });

  if (result.status === "failed") {
    throw new Error(result.errorMessage ?? `Catalog ingestion failed for run ${result.runId}`);
  }

  return { dataRoot, products: products.length, result };
}
