import type { IngredientFlagKey, ProductSort, RetailerCode } from "../codes.js";

export interface ProductQueryInput {
  cityId: string;
  pageSize?: number;
  q?: string;
  dietPreset?: string;
  minProteinPer100g?: number;
  sort?: ProductSort;
  retailers?: RetailerCode[];
  excludeFlags?: IngredientFlagKey[];
  includeFlags?: IngredientFlagKey[];
  page?: number;
}

/**
 * Serializes catalogue filter inputs into the query string expected by GET /products.
 * Encoding stays aligned with the existing web/mobile clients.
 */
export function buildProductQuery(input: ProductQueryInput): string {
  const params = new URLSearchParams();
  params.set("cityId", input.cityId);

  if (input.pageSize !== undefined) {
    params.set("pageSize", String(input.pageSize));
  }

  if (input.page !== undefined) {
    params.set("page", String(input.page));
  }

  const q = input.q?.trim();
  if (q) {
    params.set("q", q);
  }

  if (input.dietPreset) {
    params.set("dietPreset", input.dietPreset);
  }

  if (input.minProteinPer100g !== undefined && input.minProteinPer100g > 0) {
    params.set("minProteinPer100g", String(input.minProteinPer100g));
  }

  if (input.sort && input.sort !== "relevance") {
    params.set("sort", input.sort);
  }

  for (const retailer of input.retailers ?? []) {
    params.append("retailers", retailer);
  }

  for (const flag of input.excludeFlags ?? []) {
    params.append("excludeFlags", flag);
  }

  for (const flag of input.includeFlags ?? []) {
    params.append("includeFlags", flag);
  }

  return params.toString();
}
