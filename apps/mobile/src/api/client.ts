import { buildProductQuery, createCatalogueClient } from "@smartfood/shared";
import type {
  BarcodeLookupDtoParsed,
  CityDto,
  ProductDetailDto,
  ProductsListDto,
  RetailerDto,
  ProductQueryInput,
} from "@smartfood/shared";
import type { FiltersResponse } from "./types.js";
import { resolveApiUrl } from "../api-url.js";

const API_URL = resolveApiUrl(process.env.EXPO_PUBLIC_API_URL);

const catalogue = createCatalogueClient({ baseUrl: API_URL });

export interface MobileCatalogueApi {
  cities(): Promise<CityDto[]>;
  filters(): Promise<FiltersResponse>;
  retailers(cityId: string): Promise<RetailerDto[]>;
  products(queryString: string): Promise<ProductsListDto>;
  product(id: string): Promise<ProductDetailDto>;
  barcodeLookup(barcode: string, cityId?: string): Promise<BarcodeLookupDtoParsed>;
}

export const api: MobileCatalogueApi = {
  cities: catalogue.getCities.bind(catalogue),
  filters: catalogue.getFilters.bind(catalogue),
  retailers: catalogue.getRetailers.bind(catalogue),
  products: catalogue.getProducts.bind(catalogue),
  product: catalogue.getProduct.bind(catalogue),
  barcodeLookup: catalogue.getBarcodeLookup.bind(catalogue),
};

export function buildCatalogueQuery(input: ProductQueryInput): string {
  return buildProductQuery(input);
}

export { API_URL, catalogue };
