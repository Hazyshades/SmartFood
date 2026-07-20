export * from "./types.js";
export * from "./adapters/kuper-korotko.adapter.js";
export * from "./adapters/pyaterochka-sample.adapter.js";
export * from "./adapters/placeholder-retailer.adapter.js";
export * from "./normalization/ingredients.js";
export * from "./normalization/nutrition.js";
export * from "./normalization/product.js";
export * from "./normalization/text.js";

import { join } from "node:path";
import type { CityContext, NormalizedProductInput, RetailerAdapter } from "./types.js";
import { KuperKorotkoAdapter } from "./adapters/kuper-korotko.adapter.js";
import { PlaceholderRetailerAdapter } from "./adapters/placeholder-retailer.adapter.js";
import { PyaterochkaSampleAdapter } from "./adapters/pyaterochka-sample.adapter.js";

export function createDefaultAdapters(dataRoot: string): RetailerAdapter[] {
  return [
    new PyaterochkaSampleAdapter(join(dataRoot, "pyaterochka", "product_result.json")),
    new KuperKorotkoAdapter(join(dataRoot, "Korotko", "out")),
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
