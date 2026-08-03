import { buildProductQuery, createCatalogueClient } from "@smartfood/shared";
import type { AnalyticsClient, ProductQueryInput } from "@smartfood/shared";
import { wrapCatalogueClient } from "../analytics/wrap-catalogue-client.js";
import type { CatalogueApi } from "../analytics/wrap-catalogue-client.js";
import { resolveApiUrl } from "../api-url.js";
const API_URL = resolveApiUrl(import.meta.env.VITE_API_URL);

const catalogue = createCatalogueClient({ baseUrl: API_URL });

export function createCatalogueApi(track?: AnalyticsClient["track"]): CatalogueApi {
  if (track !== undefined) return wrapCatalogueClient(catalogue, track);

  return {
    cities: catalogue.getCities,
    filters: catalogue.getFilters,
    retailers: catalogue.getRetailers,
    products: catalogue.getProducts,
    product: catalogue.getProduct,
  };
}

export const api = createCatalogueApi();

export function buildCatalogueQuery(input: ProductQueryInput): string {
  return buildProductQuery(input);
}

export { API_URL, catalogue };
