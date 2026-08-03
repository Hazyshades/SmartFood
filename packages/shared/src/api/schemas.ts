import { z } from "zod";
import { ingredientFlagKeys, retailerCodes } from "../codes.js";

export const confidenceStateSchema = z.enum(["confirmed", "likely", "unknown", "conflict"]);
export const freshnessStateSchema = z.enum(["fresh", "stale", "unknown"]);
export const retailerCodeSchema = z.enum(retailerCodes);
export const ingredientFlagKeySchema = z.enum(ingredientFlagKeys);

export const cityDtoSchema = z.object({
  id: z.string(),
  name: z.string(),
  timezone: z.string(),
});

export const retailerDtoSchema = z.object({
  code: retailerCodeSchema,
  name: z.string(),
  hasData: z.boolean(),
});

export const ingredientFlagDtoSchema = z.object({
  key: ingredientFlagKeySchema,
  label: z.string(),
  value: z.boolean().nullable(),
  confidence: confidenceStateSchema,
  matchedTerms: z.array(z.string()),
  reason: z.string(),
});

export const nutritionDtoSchema = z.object({
  proteinPer100g: z.number().nullable(),
  fatPer100g: z.number().nullable(),
  carbsPer100g: z.number().nullable(),
  kcalPer100g: z.number().nullable(),
  confidence: confidenceStateSchema,
});

export const productOfferDtoSchema = z.object({
  retailerCode: retailerCodeSchema,
  retailerName: z.string(),
  cityId: z.string(),
  priceValue: z.number().nullable(),
  priceCurrency: z.string(),
  availability: z.string(),
  sourceUrl: z.string().nullable(),
  observedAt: z.string(),
  freshness: freshnessStateSchema,
});

export const productCardDtoSchema = z.object({
  id: z.string(),
  name: z.string(),
  brand: z.string().nullable(),
  packageText: z.string().nullable(),
  imageUrl: z.string().nullable(),
  nutrition: nutritionDtoSchema.nullable(),
  flags: z.array(ingredientFlagDtoSchema),
  bestOffer: productOfferDtoSchema.nullable(),
});

export const productDetailDtoSchema = productCardDtoSchema.extend({
  barcode: z.string().nullable(),
  ingredientsText: z.string().nullable(),
  offers: z.array(productOfferDtoSchema),
  sourceUrls: z.array(z.string()),
});

export const productsListDtoSchema = z.object({
  items: z.array(productCardDtoSchema),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  total: z.number().int().nonnegative(),
});

export const filtersResponseSchema = z.object({
  flags: z.array(
    z.object({
      key: ingredientFlagKeySchema,
      label: z.string(),
    }),
  ),
  presets: z.array(
    z.object({
      slug: z.string(),
      name: z.string(),
      description: z.string(),
      includeFlags: z.array(ingredientFlagKeySchema),
      excludeFlags: z.array(ingredientFlagKeySchema),
      minProteinPer100g: z.number().nullable(),
      maxCarbsPer100g: z.number().nullable(),
    }),
  ),
});

export const externalProductDtoSchema = z.object({
  source: z.literal("openfoodfacts"),
  barcode: z.string(),
  name: z.string(),
  brand: z.string().nullable(),
  imageUrl: z.string().nullable(),
  ingredientsText: z.string().nullable(),
  nutrition: nutritionDtoSchema.nullable(),
  sourceUrl: z.string(),
});

export const barcodeLookupDtoSchema = z.object({
  barcode: z.string(),
  normalizedBarcode: z.string().nullable(),
  match: z.enum(["local", "external", "none"]),
  confidence: confidenceStateSchema,
  freshness: freshnessStateSchema,
  reason: z.enum(["invalid-barcode", "not-found", "conflict"]).nullable(),
  product: productDetailDtoSchema.nullable(),
  externalProduct: externalProductDtoSchema.nullable(),
});

export type CityDtoParsed = z.infer<typeof cityDtoSchema>;
export type RetailerDtoParsed = z.infer<typeof retailerDtoSchema>;
export type ProductCardDtoParsed = z.infer<typeof productCardDtoSchema>;
export type ProductDetailDtoParsed = z.infer<typeof productDetailDtoSchema>;
export type ProductsListDto = z.infer<typeof productsListDtoSchema>;
export type FiltersResponseParsed = z.infer<typeof filtersResponseSchema>;
export type ExternalProductDtoParsed = z.infer<typeof externalProductDtoSchema>;
export type BarcodeLookupDtoParsed = z.infer<typeof barcodeLookupDtoSchema>;
