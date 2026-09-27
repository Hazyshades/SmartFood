import { normalizeBarcode } from "@smartfood/shared";
import type { NormalizedProductInput, RawProductSnapshotInput } from "../types.js";
import { deriveIngredientFlags } from "./ingredients.js";
import { mergeNutrition, nutritionFromRussianText } from "./nutrition.js";
import { extractPackageText, makeCanonicalKey, normalizeWhitespace } from "./text.js";

export function buildNormalizedProduct(input: {
  rawSnapshot: RawProductSnapshotInput;
  name: string;
  brand?: string | null;
  packageText?: string | null;
  imageUrls?: string[];
  barcode?: string | null;
  ingredientsText?: string | null;
  marketingText?: string | null;
  nutrition?: NormalizedProductInput["nutrition"];
  allowTextNutrition?: boolean;
  priceValue?: number | null;
  priceCurrency?: string;
  availability?: "available" | "unavailable" | "unknown";
  retailerName: string;
  referenceStoreName?: string | null;
}): NormalizedProductInput {
  const name = normalizeWhitespace(input.name);
  const brand = normalizeWhitespace(input.brand) || null;
  const packageText = extractPackageText(name, input.packageText) ?? null;
  const ingredientsText = normalizeWhitespace(input.ingredientsText) || null;
  const marketingText = normalizeWhitespace(input.marketingText) || null;
  const textNutrition = input.allowTextNutrition === false
    ? undefined
    : nutritionFromRussianText([ingredientsText, marketingText].filter(Boolean).join(" "), "text");
  const nutrition = input.nutrition
    ? textNutrition
      ? mergeNutrition(input.nutrition, textNutrition)
      : input.nutrition
    : textNutrition ?? nutritionFromRussianText("", "unavailable");
  const imageUrls = [...new Set(input.imageUrls ?? [])].filter(Boolean);
  // An unusable barcode must collapse to null: Product.barcode is unique, so a
  // blank or malformed value would collide with the next product of the same
  // kind and take the whole import down.
  const barcode = normalizeBarcode(input.barcode);
  const canonicalKey = barcode
    ? `barcode:${barcode}`
    : makeCanonicalKey([brand, name, packageText]);

  return {
    canonicalKey,
    source: input.rawSnapshot.source,
    retailerCode: input.rawSnapshot.retailerCode,
    sourceProductId: input.rawSnapshot.sourceProductId,
    sourceUrl: input.rawSnapshot.sourceUrl,
    barcode,
    barcodeSource: barcode ? "retailer" : null,
    barcodeConfidence: barcode ? "confirmed" : "unknown",
    name,
    brand,
    packageText,
    imageUrls,
    searchText: [name, brand, packageText, ingredientsText, marketingText].filter(Boolean).join(" "),
    ingredientsText,
    ingredientsConfidence: ingredientsText ? "confirmed" : "unknown",
    nutrition,
    flags: deriveIngredientFlags({ ingredientsText, marketingText }),
    offer: {
      retailerCode: input.rawSnapshot.retailerCode,
      retailerName: input.retailerName,
      cityId: input.rawSnapshot.cityId,
      referenceStoreCode: input.rawSnapshot.referenceStoreCode,
      referenceStoreName: input.referenceStoreName ?? null,
      priceValue: input.priceValue ?? null,
      priceCurrency: input.priceCurrency ?? "RUB",
      availability: input.availability ?? "unknown",
      sourceUrl: input.rawSnapshot.sourceUrl,
      observedAt: input.rawSnapshot.fetchedAt,
    },
    rawSnapshot: input.rawSnapshot,
  };
}
