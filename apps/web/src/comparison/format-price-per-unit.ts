import type { PricePerUnit } from "@smartfood/shared";

const unitLabels: Record<PricePerUnit["base"], string> = {
  per100g: "100 г",
  per100ml: "100 мл",
  perPiece: "шт",
};

/** Formats the normalized comparison price without inventing a value for unknown units. */
export function formatPricePerUnit(pricePerUnit: PricePerUnit | null): string {
  if (pricePerUnit === null) return "нет данных";
  const value = pricePerUnit.value.toFixed(2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1");
  return `${value} ₽/${unitLabels[pricePerUnit.base]}`;
}
