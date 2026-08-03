import { buildComparisonRow } from "@smartfood/shared";
import type { ComparisonProduct, ComparisonRow } from "@smartfood/shared";

/** Builds the shared rows that each comparison drawer column renders. */
export function buildComparisonRows(products: readonly ComparisonProduct[]): ComparisonRow[] {
  const rows: ComparisonRow[] = [];
  for (const product of products) {
    rows.push(buildComparisonRow(product));
  }
  return rows;
}
