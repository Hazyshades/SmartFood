import type { BarcodeSource, ConfidenceState, IngredientFlagDto, RetailerCode } from "@smartfood/shared";

export interface CityContext {
  cityId: string;
  cityName: string;
  referenceStoreCode?: string;
  referenceStoreName?: string;
}

export interface RetailerAdapter {
  readonly retailerCode: RetailerCode;
  readonly retailerName: string;
  fetchCatalog(city: CityContext): Promise<SourceCatalogItem[]>;
  fetchProductDetails(sourceProductId: string, city: CityContext): Promise<unknown>;
  mapToRawSnapshot(input: unknown, city: CityContext): RawProductSnapshotInput;
  extractNormalizedFields(snapshot: RawProductSnapshotInput): NormalizedProductInput;
}

export interface SourceCatalogItem {
  sourceProductId: string;
  sourceUrl: string | null;
  name: string;
  payload: unknown;
}

export interface RawProductSnapshotInput {
  source: string;
  retailerCode: RetailerCode;
  sourceProductId: string;
  sourceUrl: string | null;
  cityId: string;
  referenceStoreCode: string | null;
  payload: unknown;
  fetchedAt: Date;
}

export interface NormalizedNutritionInput {
  proteinPer100g: number | null;
  fatPer100g: number | null;
  carbsPer100g: number | null;
  kcalPer100g: number | null;
  confidence: ConfidenceState;
  source: string;
}

export interface NormalizedOfferInput {
  retailerCode: RetailerCode;
  retailerName: string;
  cityId: string;
  referenceStoreCode: string | null;
  referenceStoreName: string | null;
  priceValue: number | null;
  priceCurrency: string;
  availability: "available" | "unavailable" | "unknown";
  sourceUrl: string | null;
  observedAt: Date;
}

export interface NormalizedProductInput {
  canonicalKey: string;
  source: string;
  retailerCode: RetailerCode;
  sourceProductId: string;
  sourceUrl: string | null;
  barcode: string | null;
  /**
   * Provenance of `barcode`; `null` when no EAN is known.
   * `retailer` means the source system shipped it, `openfoodfacts` means we
   * back-filled it from OFF and it should be `likely` at best.
   */
  barcodeSource: BarcodeSource | null;
  /**
   * Confidence of `barcode`. Ingest sets `confirmed` for retailer-provided EANs
   * and `unknown` when the field is null; enrichment CLI is the only writer of
   * `likely`/`conflict`.
   */
  barcodeConfidence: ConfidenceState;
  name: string;
  brand: string | null;
  packageText: string | null;
  imageUrls: string[];
  searchText: string;
  ingredientsText: string | null;
  ingredientsConfidence: ConfidenceState;
  nutrition: NormalizedNutritionInput;
  flags: IngredientFlagDto[];
  offer: NormalizedOfferInput;
  rawSnapshot: RawProductSnapshotInput;
}
