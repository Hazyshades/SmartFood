import { z } from "zod";

export const confidenceStates = ["confirmed", "likely", "unknown", "conflict"] as const;
export type ConfidenceState = (typeof confidenceStates)[number];

export const freshnessStates = ["fresh", "stale", "unknown"] as const;
export type FreshnessState = (typeof freshnessStates)[number];

export const qualityGateStatuses = ["pass", "warn", "fail"] as const;
export type QualityGateStatus = (typeof qualityGateStatuses)[number];

export const barcodeSources = ["retailer", "openfoodfacts"] as const;
export type BarcodeSource = (typeof barcodeSources)[number];

export const DEFAULT_INGEST_INGREDIENTS_COVERAGE_WARN = 0.5;
export const DEFAULT_INGEST_NUTRITION_COVERAGE_WARN = 0.3;
export const NUTRITION_CONFLICT_EPSILON = 0.05;

export function hasCompleteMacroSet(input: {
  proteinPer100g: number | null | undefined;
  fatPer100g: number | null | undefined;
  carbsPer100g: number | null | undefined;
}): boolean {
  return input.proteinPer100g != null && input.fatPer100g != null && input.carbsPer100g != null;
}

export function hasAnyMacro(input: {
  proteinPer100g: number | null | undefined;
  fatPer100g: number | null | undefined;
  carbsPer100g: number | null | undefined;
  kcalPer100g?: number | null | undefined;
}): boolean {
  return [input.proteinPer100g, input.fatPer100g, input.carbsPer100g, input.kcalPer100g].some((value) => value != null);
}

/** Structured extractions may be confirmed only with a complete protein/fat/carbs set. */
export function resolveStructuredNutritionConfidence(input: {
  proteinPer100g: number | null | undefined;
  fatPer100g: number | null | undefined;
  carbsPer100g: number | null | undefined;
  kcalPer100g?: number | null | undefined;
}): ConfidenceState {
  if (!hasAnyMacro(input)) {
    return "unknown";
  }
  return hasCompleteMacroSet(input) ? "confirmed" : "likely";
}

/** Default offer freshness SLO window used by API/demo unless overridden. */
export const DEFAULT_OFFER_FRESHNESS_MAX_AGE_HOURS = 72;

export function resolveOfferFreshness(
  observedAt: string | Date | null | undefined,
  options: { now?: Date; maxAgeHours?: number } = {},
): FreshnessState {
  if (observedAt == null || observedAt === "") {
    return "unknown";
  }
  const observed = observedAt instanceof Date ? observedAt : new Date(observedAt);
  if (Number.isNaN(observed.getTime())) {
    return "unknown";
  }
  const maxAgeHours = options.maxAgeHours ?? DEFAULT_OFFER_FRESHNESS_MAX_AGE_HOURS;
  if (!Number.isFinite(maxAgeHours) || maxAgeHours < 0) {
    return "unknown";
  }
  const now = options.now ?? new Date();
  const ageMs = now.getTime() - observed.getTime();
  if (ageMs < 0) {
    return "fresh";
  }
  return ageMs <= maxAgeHours * 60 * 60 * 1000 ? "fresh" : "stale";
}

import {
  ingredientFlagKeys,
  retailerCodes,
  productSortValues,
  type IngredientFlagKey,
  type RetailerCode,
  type ProductSort,
} from "./codes.js";

export {
  ingredientFlagKeys,
  retailerCodes,
  productSortValues,
  type IngredientFlagKey,
  type RetailerCode,
  type ProductSort,
};

export const filterQuerySchema = z.object({
  cityId: z.string().min(1).default("moscow"),
  retailers: z.array(z.enum(retailerCodes)).default([]),
  q: z.string().trim().optional(),
  excludeFlags: z.array(z.enum(ingredientFlagKeys)).default([]),
  includeFlags: z.array(z.enum(ingredientFlagKeys)).default([]),
  minProteinPer100g: z.number().min(0).max(100).optional(),
  dietPreset: z.string().trim().optional(),
  sort: z.enum(productSortValues).default("relevance"),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(30),
});

export type FilterQuery = z.infer<typeof filterQuerySchema>;

export interface CityDto {
  id: string;
  name: string;
  timezone: string;
}

export interface RetailerDto {
  code: RetailerCode;
  name: string;
  hasData: boolean;
}

export interface IngredientFlagDto {
  key: IngredientFlagKey;
  label: string;
  value: boolean | null;
  confidence: ConfidenceState;
  matchedTerms: string[];
  reason: string;
}

export interface NutritionDto {
  proteinPer100g: number | null;
  fatPer100g: number | null;
  carbsPer100g: number | null;
  kcalPer100g: number | null;
  confidence: ConfidenceState;
}

export interface ProductOfferDto {
  retailerCode: RetailerCode;
  retailerName: string;
  cityId: string;
  priceValue: number | null;
  priceCurrency: string;
  availability: string;
  sourceUrl: string | null;
  observedAt: string;
  freshness: FreshnessState;
}

export interface ProductCardDto {
  id: string;
  name: string;
  brand: string | null;
  packageText: string | null;
  imageUrl: string | null;
  nutrition: NutritionDto | null;
  flags: IngredientFlagDto[];
  bestOffer: ProductOfferDto | null;
}

export interface ProductDetailDto extends ProductCardDto {
  barcode: string | null;
  ingredientsText: string | null;
  offers: ProductOfferDto[];
  sourceUrls: string[];
}

export interface ExternalProductDto {
  source: "openfoodfacts";
  barcode: string;
  name: string;
  brand: string | null;
  imageUrl: string | null;
  ingredientsText: string | null;
  nutrition: NutritionDto | null;
  sourceUrl: string;
}

export type BarcodeMatch = "local" | "external" | "none";
export type BarcodeReason = "invalid-barcode" | "not-found" | "conflict";

export interface BarcodeLookupDto {
  barcode: string;
  normalizedBarcode: string | null;
  match: BarcodeMatch;
  confidence: ConfidenceState;
  freshness: FreshnessState;
  reason: BarcodeReason | null;
  product: ProductDetailDto | null;
  externalProduct: ExternalProductDto | null;
}

export interface IngestionQualityReportDto {
  productCount: number;
  offerCount: number;
  snapshotCount: number;
  uniqueCanonicalKeys: number;
  duplicateCanonicalKeys: number;
  ingredientsCoverage: number;
  nutritionCoverage: number;
  completeNutritionCoverage: number;
  confirmedNutritionCoverage: number;
  thresholds: {
    ingredientsCoverageWarn: number;
    nutritionCoverageWarn: number;
  };
  reasons: string[];
}

export interface DataHealthRetailerDto {
  retailerCode: RetailerCode;
  retailerName: string;
  offerCount: number;
  freshOfferCount: number;
  staleOfferCount: number;
  unknownFreshnessCount: number;
  ingredientsCoverage: number;
  nutritionCoverage: number;
  confirmedNutritionCoverage: number;
  barcodeCoverage: number;
  confirmedBarcodeCoverage: number;
}

export interface DataHealthRunDto {
  id: string;
  status: string;
  trigger: string;
  cityId: string;
  startedAt: string;
  finishedAt: string | null;
  productsUpserted: number;
  offersUpserted: number;
  snapshotsCreated: number;
  qualityGateStatus: QualityGateStatus | null;
  qualityReport: IngestionQualityReportDto | null;
  errorMessage: string | null;
}

export interface DataHealthReportDto {
  cityId: string;
  generatedAt: string;
  freshnessMaxAgeHours: number;
  overall: {
    offerCount: number;
    freshOfferCount: number;
    staleOfferCount: number;
    unknownFreshnessCount: number;
    ingredientsCoverage: number;
    nutritionCoverage: number;
    confirmedNutritionCoverage: number;
    barcodeCoverage: number;
    confirmedBarcodeCoverage: number;
  };
  retailers: DataHealthRetailerDto[];
  latestRuns: DataHealthRunDto[];
}

export interface FilterPresetDto {
  slug: string;
  name: string;
  description: string;
  includeFlags: IngredientFlagKey[];
  excludeFlags: IngredientFlagKey[];
  minProteinPer100g: number | null;
  maxCarbsPer100g: number | null;
}

export const filterPresets: FilterPresetDto[] = [
  {
    slug: "no-palm-oil",
    name: "Без пальмового масла",
    description: "Исключает продукты, где пальмовое масло или пальмовый жир найдены в составе.",
    includeFlags: [],
    excludeFlags: ["contains_palm_oil"],
    minProteinPer100g: null,
    maxCarbsPer100g: null,
  },
  {
    slug: "high-protein",
    name: "Высокий белок",
    description: "Показывает продукты с белком от 10 г на 100 г.",
    includeFlags: [],
    excludeFlags: [],
    minProteinPer100g: 10,
    maxCarbsPer100g: null,
  },
  {
    slug: "no-added-sugar",
    name: "Без добавленного сахара",
    description: "Исключает продукты, где сахар или сиропы явно найдены в составе.",
    includeFlags: [],
    excludeFlags: ["contains_added_sugar"],
    minProteinPer100g: null,
    maxCarbsPer100g: null,
  },
  {
    slug: "fitness",
    name: "Фитнес",
    description: "Белок от 10 г и без пальмового масла.",
    includeFlags: [],
    excludeFlags: ["contains_palm_oil"],
    minProteinPer100g: 10,
    maxCarbsPer100g: null,
  },
  {
    slug: "keto",
    name: "Кето",
    description: "Без добавленного сахара, низкие углеводы и без пальмового масла.",
    includeFlags: [],
    excludeFlags: ["contains_added_sugar", "contains_palm_oil"],
    minProteinPer100g: null,
    maxCarbsPer100g: 10,
  },
  {
    slug: "diabetes",
    name: "Диабет",
    description: "Без добавленного сахара; продукты с неизвестным составом не проходят строгий фильтр.",
    includeFlags: [],
    excludeFlags: ["contains_added_sugar"],
    minProteinPer100g: null,
    maxCarbsPer100g: null,
  },
];

export const flagLabels: Record<IngredientFlagKey, string> = {
  contains_palm_oil: "Пальмовое масло",
  contains_added_sugar: "Добавленный сахар",
  contains_sweetener: "Подсластители",
  contains_gluten: "Глютен",
};

export {
  buildProductQuery,
  createApiTransport,
  createCatalogueClient,
  withV1Base,
  CatalogueResponseValidationError,
  cityDtoSchema,
  retailerDtoSchema,
  productCardDtoSchema,
  productDetailDtoSchema,
  productsListDtoSchema,
  filtersResponseSchema,
  externalProductDtoSchema,
  barcodeLookupDtoSchema,
} from "./api/index.js";
export type {
  ProductQueryInput,
  ApiTransport,
  ApiTransportOptions,
  FetchLike,
  CatalogueClient,
  ProductsListDto,
  ExternalProductDtoParsed,
  BarcodeLookupDtoParsed,
} from "./api/index.js";

export {
  productEventNames,
  eventClients,
  EVENTS_BATCH_MAX,
  EVENT_PROPS_MAX_BYTES,
  productEventSchema,
  eventsEnvelopeSchema,
  eventsEnvelopeBaseSchema,
  eventsAckSchema,
} from "./events/schema.js";
export type {
  ProductEventName,
  EventClient,
  ProductEvent,
  EventsEnvelope,
  EventsEnvelopeBase,
  EventsAckDto,
} from "./events/schema.js";

export { computePricePerUnit, pricePerUnitBases } from "./pricing/price-per-unit.js";
export type { PricePerUnit, PricePerUnitBase } from "./pricing/price-per-unit.js";

export {
  createAnalyticsClient,
  resolveInstallId,
  defaultRandomUUID,
} from "./analytics/index.js";
export type {
  AnalyticsClient,
  AnalyticsClientOptions,
  EventProps,
  InstallStorage,
  ResolveInstallIdOptions,
} from "./analytics/index.js";

export {
  buildComparisonRow,
  toggleComparisonSelection,
  canOpenComparison,
  COMPARISON_MIN_ITEMS,
  COMPARISON_MAX_ITEMS,
} from "./comparison/index.js";
export type { ComparisonProduct, ComparisonRow } from "./comparison/index.js";

export { normalizeBarcode } from "./barcode/normalize.js";
