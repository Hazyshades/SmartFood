import type { PricePerUnit } from "@smartfood/shared";

const UNIT_LABELS: Record<PricePerUnit["base"], string> = {
  per100g: "100 г",
  per100ml: "100 мл",
  perPiece: "шт",
};

export function formatPricePerUnit(pricePerUnit: PricePerUnit | null): string {
  if (pricePerUnit === null) {
    return "—";
  }
  return `${Number(pricePerUnit.value.toFixed(2))} ₽/${UNIT_LABELS[pricePerUnit.base]}`;
}
