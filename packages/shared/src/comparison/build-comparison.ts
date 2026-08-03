import type { ProductCardDto, ProductDetailDto, ProductOfferDto } from "../index.js";
import { computePricePerUnit, type PricePerUnit } from "../pricing/price-per-unit.js";

/** Web and mobile compare exactly 2 or 3 products; anything else is a bug. */
export const COMPARISON_MIN_ITEMS = 2;
export const COMPARISON_MAX_ITEMS = 3;

export type ComparisonProduct = ProductCardDto | ProductDetailDto;

export interface ComparisonRow {
  id: string;
  name: string;
  brand: string | null;
  packageText: string | null;
  imageUrl: string | null;
  bestOffer: ProductOfferDto | null;
  pricePerUnit: PricePerUnit | null;
  proteinPer100g: number | null;
  fatPer100g: number | null;
  carbsPer100g: number | null;
  kcalPer100g: number | null;
  flagsPresent: string[];
  flagsAbsent: string[];
  confidenceState: string;
}

/**
 * Deterministic view-model row for one side of the comparison. Web and mobile
 * MUST render from these rows so they cannot diverge on unit price, flag
 * grouping, or confidence rollup (paritet #4).
 */
export function buildComparisonRow(product: ComparisonProduct): ComparisonRow {
  const bestOffer = product.bestOffer ?? null;
  return {
    id: product.id,
    name: product.name,
    brand: product.brand,
    packageText: product.packageText,
    imageUrl: product.imageUrl,
    bestOffer,
    pricePerUnit: computePricePerUnit(bestOffer?.priceValue, product.packageText),
    proteinPer100g: product.nutrition?.proteinPer100g ?? null,
    fatPer100g: product.nutrition?.fatPer100g ?? null,
    carbsPer100g: product.nutrition?.carbsPer100g ?? null,
    kcalPer100g: product.nutrition?.kcalPer100g ?? null,
    flagsPresent: product.flags.filter((flag) => flag.value === true).map((flag) => flag.label),
    flagsAbsent: product.flags.filter((flag) => flag.value === false).map((flag) => flag.label),
    confidenceState: rollupConfidence(product),
  };
}

/**
 * Pure selection reducer: no React, no storage. Enforces the 3-product ceiling
 * so both platforms treat "add a fourth" identically (silently ignored).
 */
export function toggleComparisonSelection(current: readonly string[], productId: string): string[] {
  const set = new Set(current);
  if (set.has(productId)) {
    set.delete(productId);
    return [...set];
  }
  if (set.size >= COMPARISON_MAX_ITEMS) {
    return [...set];
  }
  return [...set, productId];
}

export function canOpenComparison(selection: readonly string[]): boolean {
  return selection.length >= COMPARISON_MIN_ITEMS && selection.length <= COMPARISON_MAX_ITEMS;
}

function rollupConfidence(product: ComparisonProduct): "confirmed" | "likely" | "unknown" | "conflict" {
  if (product.flags.some((flag) => flag.confidence === "conflict") || product.nutrition?.confidence === "conflict") {
    return "conflict";
  }
  const allFlagsUnknown = product.flags.every((flag) => flag.confidence === "unknown");
  const nutritionMissing = !product.nutrition || product.nutrition.confidence === "unknown";
  if (allFlagsUnknown && nutritionMissing) {
    return "unknown";
  }
  if (product.flags.some((flag) => flag.confidence === "likely") || product.nutrition?.confidence === "likely") {
    return "likely";
  }
  return "confirmed";
}
