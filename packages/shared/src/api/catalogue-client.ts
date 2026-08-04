import { z } from "zod";
import {
  barcodeLookupDtoSchema,
  cityDtoSchema,
  filtersResponseSchema,
  productDetailDtoSchema,
  productsListDtoSchema,
  retailerDtoSchema,
  type BarcodeLookupDtoParsed,
  type CityDtoParsed,
  type FiltersResponseParsed,
  type ProductDetailDtoParsed,
  type ProductsListDto,
  type RetailerDtoParsed,
} from "./schemas.js";
import { createApiTransport, type ApiTransportOptions } from "./transport.js";

export class CatalogueResponseValidationError extends Error {
  readonly issues: z.ZodIssue[];

  constructor(path: string, issues: z.ZodIssue[]) {
    super(`Catalogue response validation failed for ${path}: ${issues.map((issue) => issue.message).join("; ")}`);
    this.name = "CatalogueResponseValidationError";
    this.issues = issues;
  }
}

export interface CatalogueClient {
  readonly baseUrl: string;
  getJson<T>(path: string, schema: z.ZodType<T>): Promise<T>;
  getCities(): Promise<CityDtoParsed[]>;
  getFilters(): Promise<FiltersResponseParsed>;
  getRetailers(cityId: string): Promise<RetailerDtoParsed[]>;
  getProducts(queryString: string): Promise<ProductsListDto>;
  getProduct(id: string): Promise<ProductDetailDtoParsed>;
  getBarcodeLookup(barcode: string, cityId?: string): Promise<BarcodeLookupDtoParsed>;
}

/**
 * Versioned catalogue client: all paths are resolved under `/v1` and response
 * bodies are runtime-validated before returning to web/mobile callers.
 */
export function createCatalogueClient(options: ApiTransportOptions): CatalogueClient {
  const transport = createApiTransport({
    baseUrl: withV1Base(options.baseUrl),
    fetchImpl: options.fetchImpl,
  });

  async function getJson<T>(path: string, schema: z.ZodType<T>): Promise<T> {
    const payload = await transport.getJson<unknown>(normalizePath(path));
    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      throw new CatalogueResponseValidationError(path, parsed.error.issues);
    }
    return parsed.data;
  }

  return {
    baseUrl: transport.baseUrl,
    getJson,
    getCities: () => getJson("/cities", z.array(cityDtoSchema)),
    getFilters: () => getJson("/filters", filtersResponseSchema),
    getRetailers: (cityId: string) =>
      getJson(`/retailers?cityId=${encodeURIComponent(cityId)}`, z.array(retailerDtoSchema)),
    getProducts: (queryString: string) => getJson(`/products?${queryString}`, productsListDtoSchema),
    getProduct: (id: string) => getJson(`/products/${encodeURIComponent(id)}`, productDetailDtoSchema),
    getBarcodeLookup: (barcode: string, cityId?: string) => {
      const suffix = cityId ? `?cityId=${encodeURIComponent(cityId)}` : "";
      return getJson(`/products/by-barcode/${encodeURIComponent(barcode)}${suffix}`, barcodeLookupDtoSchema);
    },
  };
}

export function withV1Base(baseUrl: string): string {
  const normalized = baseUrl.replace(/\/+$/, "");
  return normalized.endsWith("/v1") ? normalized : `${normalized}/v1`;
}

function normalizePath(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  const withoutV1 = path.replace(/^\/v1(?=\/|$)/, "");
  return withoutV1.startsWith("/") ? withoutV1 : `/${withoutV1}`;
}
