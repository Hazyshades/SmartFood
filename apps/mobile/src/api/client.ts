import { buildProductQuery, createApiTransport, type ProductQueryInput } from "@smartfood/shared";
import { resolveApiUrl } from "../api-url.js";

const API_URL = resolveApiUrl(process.env.EXPO_PUBLIC_API_URL);

const transport = createApiTransport({ baseUrl: API_URL });

export function api<T>(path: string): Promise<T> {
  return transport.getJson<T>(path);
}

export function buildCatalogueQuery(input: ProductQueryInput): string {
  return buildProductQuery(input);
}

export { API_URL };
