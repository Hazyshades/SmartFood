export const pricePerUnitBases = ["per100g", "per100ml", "perPiece"] as const;
export type PricePerUnitBase = (typeof pricePerUnitBases)[number];

export interface PricePerUnit {
  /** Price per 100 g, per 100 ml, or per piece, rounded to 2 decimals. */
  value: number;
  base: PricePerUnitBase;
}

/**
 * Matches normalized `packageText` produced by ingest (`"180 г"`, `"1,5 кг"`,
 * `"10 шт"`). Lookahead instead of `\b`: JS word boundaries do not work after
 * Cyrillic letters.
 */
const QUANTITY_PATTERN = /(\d+(?:[.,]\d+)?)\s*(кг|г|л|мл|шт)(?![\p{L}\d])/iu;

/**
 * Single source of comparable prices for web and mobile compare screens.
 * Returns `null` for missing/unparsable/zero quantities — never 0 or a guess.
 */
export function computePricePerUnit(
  priceValue: number | null | undefined,
  packageText: string | null | undefined,
): PricePerUnit | null {
  if (priceValue == null || !Number.isFinite(priceValue) || priceValue <= 0) {
    return null;
  }
  const match = packageText?.match(QUANTITY_PATTERN);
  if (!match) {
    return null;
  }
  const amount = Number(match[1].replace(",", "."));
  if (!Number.isFinite(amount) || amount <= 0) {
    return null;
  }
  switch (match[2].toLowerCase()) {
    case "кг":
      return { value: round2((priceValue / (amount * 1000)) * 100), base: "per100g" };
    case "г":
      return { value: round2((priceValue / amount) * 100), base: "per100g" };
    case "л":
      return { value: round2((priceValue / (amount * 1000)) * 100), base: "per100ml" };
    case "мл":
      return { value: round2((priceValue / amount) * 100), base: "per100ml" };
    case "шт":
      return { value: round2(priceValue / amount), base: "perPiece" };
    default:
      return null;
  }
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
