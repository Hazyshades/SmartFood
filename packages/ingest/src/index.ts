export * from "./types.js";
export * from "./adapters/kuper-korotko.adapter.js";
export * from "./adapters/pyaterochka-catalog.adapter.js";
export * from "./adapters/pyaterochka-sample.adapter.js";
export * from "./adapters/placeholder-retailer.adapter.js";
export * from "./normalization/ingredients.js";
export * from "./normalization/nutrition.js";
export * from "./normalization/product.js";
export * from "./normalization/text.js";
export * from "./enrichment/index.js";

import { join } from "node:path";
import type { CityContext, NormalizedProductInput, RetailerAdapter } from "./types.js";
import { KuperKorotkoAdapter } from "./adapters/kuper-korotko.adapter.js";
import { PlaceholderRetailerAdapter } from "./adapters/placeholder-retailer.adapter.js";
import { PyaterochkaCatalogAdapter } from "./adapters/pyaterochka-catalog.adapter.js";

export interface DefaultSourcePaths {
  pyaterochkaOut: string;
  korotkoOut: string;
}

/**
 * Resolves the fixture locations consumed by the default ingestion adapters.
 * Keep this alongside the adapters so scraper defaults and ingestion defaults
 * have one explicit, testable contract.
 */
export function getDefaultSourcePaths(dataRoot: string): DefaultSourcePaths {
  return {
    pyaterochkaOut: join(dataRoot, "pyaterochka", "out"),
    korotkoOut: join(dataRoot, "Korotko", "out"),
  };
}

export function createDefaultAdapters(dataRoot: string): RetailerAdapter[] {
  const sourcePaths = getDefaultSourcePaths(dataRoot);

  return [
    new PyaterochkaCatalogAdapter(sourcePaths.pyaterochkaOut),
    new KuperKorotkoAdapter(sourcePaths.korotkoOut),
    new PlaceholderRetailerAdapter("magnit", "Магнит"),
    new PlaceholderRetailerAdapter("vkusvill", "ВкусВилл"),
    new PlaceholderRetailerAdapter("dixy", "Дикси"),
  ];
}

export async function loadNormalizedProducts(adapters: RetailerAdapter[], city: CityContext): Promise<NormalizedProductInput[]> {
  const products: NormalizedProductInput[] = [];
  for (const adapter of adapters) {
    const catalog = await adapter.fetchCatalog(city);
    for (const item of catalog) {
      const raw = adapter.mapToRawSnapshot(item.payload, city);
      products.push(adapter.extractNormalizedFields(raw));
    }
  }
  return products;
}
