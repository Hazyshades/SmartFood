import { buildComparisonRow } from "@smartfood/shared";
import type { ComparisonRow, ProductCardDto } from "@smartfood/shared";

/** Shared rows keep mobile comparison facts identical to the web catalogue. */
export function buildComparisonRows(products: readonly ProductCardDto[]): ComparisonRow[] {
  return products.map(buildComparisonRow);
}
