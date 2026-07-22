import {
  buildProductQuery,
  createCatalogueClient,
  type ProductQueryInput,
} from "@smartfood/shared";
import { resolveApiUrl } from "../api-url.js";

const API_URL = resolveApiUrl(process.env.EXPO_PUBLIC_API_URL);

const catalogue = createCatalogueClient({ baseUrl: API_URL });

export const api = {
  cities: () => catalogue.getCities(),
  filters: () => catalogue.getFilters(),
  retailers: (cityId: string) => catalogue.getRetailers(cityId),
  products: (queryString: string) => catalogue.getProducts(queryString),
  product: (id: string) => catalogue.getProduct(id),
};

export function buildCatalogueQuery(input: ProductQueryInput): string {
  return buildProductQuery(input);
}

export { API_URL, catalogue };
