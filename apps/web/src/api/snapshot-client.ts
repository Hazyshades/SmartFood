import { confidenceStates, filterPresets, filterQuerySchema, flagLabels, ingredientFlagKeys } from "@smartfood/shared";
import type {
  CityDto,
  ProductCardDto,
  ProductDetailDto,
  ProductSort,
  RetailerCode,
  RetailerDto,
} from "@smartfood/shared";
import type { FiltersResponse } from "./types.js";
import type { CatalogueApi } from "../analytics/wrap-catalogue-client.js";

export interface SnapshotOffer {
  retailerCode: string;
  retailerName: string;
  cityId: string;
  priceValue: number | null;
  priceCurrency: string;
  availability: string;
  sourceUrl: string | null;
  observedAt: string;
  freshness: "fresh" | "stale" | "unknown";
}

export interface SnapshotProduct {
  id: string;
  name: string;
  brand: string | null;
  packageText: string | null;
  imageUrl: string | null;
  nutrition: ProductCardDto["nutrition"];
  flags: Array<{
    key: string;
    label: string;
    value: boolean | null;
    confidence: string;
    matchedTerms: string[];
    reason: string;
  }>;
  ingredientsText: string | null;
  searchText: string;
  offers: SnapshotOffer[];
}

export interface CatalogueSnapshot {
  cityId: string;
  cityName: string;
  generatedAt: string;
  retailers: Array<{ code: string; name: string }>;
  products: SnapshotProduct[];
}


const FLAG_KEYS = new Set<string>(ingredientFlagKeys);
// Mirrors the API's trusted set: only confirmed/likely may drive a filter.
const TRUSTED = new Set<string>(confidenceStates.filter((s) => s === "confirmed" || s === "likely"));

function trustedFlag(product: SnapshotProduct, key: string): boolean {
  return product.flags.some(
    (flag) => flag.key === key && flag.value === true && TRUSTED.has(flag.confidence),
  );
}

function cheapest(product: SnapshotProduct, retailerCodes: readonly string[]): number {
  const prices = scopedOffers(product, retailerCodes)
    .map((offer) => offer.priceValue)
    .filter((value): value is number => value !== null);
  return prices.length === 0 ? Number.POSITIVE_INFINITY : Math.min(...prices);
}

function scopedOffers(product: SnapshotProduct, retailerCodes: readonly string[]): SnapshotOffer[] {
  return retailerCodes.length === 0
    ? product.offers
    : product.offers.filter((offer) => retailerCodes.includes(offer.retailerCode));
}

function asNumber(value: string | null): number | undefined {
  if (value === null || value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseQuery(queryString: string) {
  const params = new URLSearchParams(queryString);
  const raw = {
    cityId: params.get("cityId") ?? undefined,
    q: params.get("q") ?? undefined,
    sort: params.get("sort") ?? undefined,
    minProteinPer100g: asNumber(params.get("minProteinPer100g")),
    dietPreset: params.get("dietPreset") ?? undefined,
    excludeFlags: params.getAll("excludeFlags"),
    includeFlags: params.getAll("includeFlags"),
    retailers: params.getAll("retailers"),
  };
  // Query strings carry text; the shared schema expects numbers. The invalid
  // "page=0" case is left to fail validation so a broken query is visible
  // rather than silently coerced to page 1.
  const pageParam = params.get("page");
  const pageSizeParam = params.get("pageSize");
  const parsed = filterQuerySchema.safeParse({
    ...raw,
    ...(pageParam === null ? {} : { page: Number(pageParam) }),
    ...(pageSizeParam === null ? {} : { pageSize: Number(pageSizeParam) }),
  });
  if (!parsed.success) {
    throw new Error(
      `Invalid catalogue query: ${parsed.error.issues.map((issue) => issue.message).join("; ")}`,
    );
  }
  // Presets expand to flag/protein filters exactly as the API does, so a
  // snapshot and a live API agree on what a preset means.
  const preset = parsed.data.dietPreset
    ? filterPresets.find((candidate) => candidate.slug === parsed.data.dietPreset)
    : undefined;
  return {
    ...parsed.data,
    excludeFlags: [...new Set([...(preset?.excludeFlags ?? []), ...parsed.data.excludeFlags])],
    includeFlags: [...new Set([...(preset?.includeFlags ?? []), ...parsed.data.includeFlags])],
    minProteinPer100g: parsed.data.minProteinPer100g ?? preset?.minProteinPer100g ?? undefined,
    maxCarbsPer100g: preset?.maxCarbsPer100g ?? undefined,
  };
}

function select(products: SnapshotProduct[], query: ReturnType<typeof parseQuery>, knownRetailers: Set<string>) {
  const retailers = query.retailers.filter((code) => knownRetailers.has(code));
  const term = query.q?.toLowerCase() ?? "";

  const matched = products.filter((product) => {
    if (retailers.length > 0 && !product.offers.some((offer) => retailers.includes(offer.retailerCode as never))) {
      return false;
    }
    if (
      term
      && !product.searchText.toLowerCase().includes(term)
      && !product.name.toLowerCase().includes(term)
    ) {
      return false;
    }
    for (const key of query.excludeFlags) {
      if (FLAG_KEYS.has(key) && trustedFlag(product, key)) return false;
    }
    for (const key of query.includeFlags) {
      if (FLAG_KEYS.has(key) && !trustedFlag(product, key)) return false;
    }
    // Nutrition gates mirror the API: a value only counts when the nutrition
    // block itself is trusted, so a preset never passes on an unverified row.
    if (query.minProteinPer100g !== undefined) {
      const nutrition = product.nutrition;
      const protein = nutrition?.proteinPer100g;
      if (!nutrition || !TRUSTED.has(nutrition.confidence) || protein === null || protein === undefined || protein < query.minProteinPer100g) {
        return false;
      }
    }
    if (query.maxCarbsPer100g !== undefined) {
      const nutrition = product.nutrition;
      const carbs = nutrition?.carbsPer100g;
      if (!nutrition || !TRUSTED.has(nutrition.confidence) || carbs === null || carbs === undefined || carbs > query.maxCarbsPer100g) {
        return false;
      }
    }
    return true;
  });

  // A total order: the API paginates in SQL with a deterministic ORDER BY, and
  // a snapshot must not reshuffle between renders either.
  const byName = (a: SnapshotProduct, b: SnapshotProduct) => a.name.localeCompare(b.name, "ru");
  if (query.sort === "protein_desc") {
    matched.sort(
      (a, b) =>
        (b.nutrition?.proteinPer100g ?? -1) - (a.nutrition?.proteinPer100g ?? -1) || byName(a, b),
    );
  } else if (query.sort === "price_asc") {
    matched.sort((a, b) => cheapest(a, retailers) - cheapest(b, retailers) || byName(a, b));
  } else {
    matched.sort(byName);
  }

  const start = (query.page - 1) * query.pageSize;
  return { retailers, pageItems: matched.slice(start, start + query.pageSize), total: matched.length };
}

function toCard(product: SnapshotProduct, retailerCodes: readonly string[]): ProductCardDto {
  const offers = scopedOffers(product, retailerCodes);
  return {
    id: product.id,
    name: product.name,
    brand: product.brand,
    packageText: product.packageText,
    imageUrl: product.imageUrl,
    nutrition: product.nutrition,
    flags: product.flags as ProductCardDto["flags"],
    bestOffer: (offers[0] ?? null) as ProductCardDto["bestOffer"],
  };
}

/**
 * Serves the catalogue from a build-time snapshot when no API is configured.
 *
 * The snapshot is several megabytes, so it is fetched once as a static asset
 * rather than bundled. Filtering mirrors the API's observable rules instead of
 * re-deriving them, and every failure is a rejected promise so the UI can show
 * its normal error state.
 */
export function createSnapshotCatalogueApi(
  load: () => Promise<CatalogueSnapshot>,
): CatalogueApi {
  let pending: Promise<CatalogueSnapshot> | null = null;
  const data = () => (pending ??= load());

  return {
    async cities() {
      const snapshot = await data();
      return [{ id: snapshot.cityId, name: snapshot.cityName, timezone: "Europe/Moscow" } satisfies CityDto];
    },
    async filters(): Promise<FiltersResponse> {
      return {
        flags: ingredientFlagKeys.map((key) => ({ key, label: flagLabels[key] })),
        presets: filterPresets,
      };
    },
    async retailers(cityId: string) {
      const snapshot = await data();
      // Every retailer the snapshot knows about is reported, and the ones
      // without a single offer are marked unavailable. The API does the same,
      // and the filter panel greys those chips instead of hiding them, so the
      // user can see which networks this snapshot simply has no data for.
      return snapshot.retailers.map((retailer) => ({
        code: retailer.code as RetailerCode,
        name: retailer.name,
        hasData: snapshot.products.some((product) =>
          product.offers.some((offer) => offer.retailerCode === retailer.code),
        ),
      })) satisfies RetailerDto[] as RetailerDto[];
    },
    async products(queryString: string) {
      const snapshot = await data();
      const query = parseQuery(queryString);
      const known = new Set(snapshot.retailers.map((retailer) => retailer.code));
      const { retailers, pageItems, total } = select(snapshot.products, query, known);
      return {
        items: pageItems.map((product) => toCard(product, retailers)),
        page: query.page,
        pageSize: query.pageSize,
        total,
      };
    },
    async product(id: string) {
      const snapshot = await data();
      const product = snapshot.products.find((candidate) => candidate.id === id);
      if (!product) {
        throw new Error(`API 404: product ${id} not found`);
      }
      return {
        ...toCard(product, []),
        barcode: null,
        ingredientsText: product.ingredientsText,
        offers: product.offers as ProductDetailDto["offers"],
        sourceUrls: product.offers
          .map((offer) => offer.sourceUrl)
          .filter((url): url is string => Boolean(url)),
      } satisfies ProductDetailDto;
    },
  };
}
