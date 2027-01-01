import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { hasAnyMacro, resolveStructuredNutritionConfidence, type RetailerCode } from "@smartfood/shared";
import type {
  CityContext,
  NormalizedNutritionInput,
  NormalizedProductInput,
  RawProductSnapshotInput,
  RetailerAdapter,
  SourceCatalogItem,
} from "../types.js";
import { buildNormalizedProduct } from "../normalization/product.js";
import { extractBrandFromCollections, extractPriceRub, normalizeWhitespace, parseDecimal } from "../normalization/text.js";

interface KorotkoSource {
  retailer?: string;
  fetched_at?: string;
  extractor_version?: string;
}

interface KorotkoFile {
  source?: KorotkoSource;
  section?: KorotkoCategory;
  category?: KorotkoCategory;
  items?: KorotkoProduct[];
  products?: KorotkoProduct[];
}

interface KorotkoCategory {
  slug?: string | null;
  name?: string | null;
}

interface KorotkoProduct {
  product_url?: string;
  external_id?: string;
  name?: string | null;
  price_line?: string | null;
  price_text?: string | null;
  composition?: string | null;
  general_info?: Record<string, unknown>;
  description?: string | null;
  collections_line?: string | null;
  images?: string[];
  image?: string | null;
  nutrition?: KorotkoNutrition | null;
  store_name?: string | null;
  store_names?: string[];
}

interface KorotkoNutrition {
  basis_g?: number | string | null;
  confidence?: "confirmed" | "likely" | "unknown" | "conflict" | null;
  protein_g?: number | string | null;
  fat_g?: number | string | null;
  carb_g?: number | string | null;
  carbs_g?: number | string | null;
  kcal_per_100g?: number | string | null;
  fields?: Partial<Record<KorotkoNutritionFieldName, KorotkoNutritionField>>;
}

type KorotkoNutritionFieldName = "protein_g" | "fat_g" | "carb_g" | "kcal_per_100g";

interface KorotkoNutritionField {
  value?: number | string | null;
  source?: string | null;
  raw_label?: string | null;
  raw_text?: string | null;
  confidence?: string | null;
}

interface KorotkoPayload extends KorotkoProduct {
  source?: KorotkoSource;
  section?: KorotkoCategory;
  category?: KorotkoCategory;
  fetchedAt?: string;
  city?: CityContext;
  categoryMemberships?: Array<{ section: KorotkoCategory; category: KorotkoCategory }>;
  detailStatus?: "complete" | "missing";
}

export class KuperKorotkoAdapter implements RetailerAdapter {
  readonly retailerCode: RetailerCode = "metro";
  readonly retailerName = "METRO";

  constructor(private readonly outDir: string) {}

  async fetchCatalog(city: CityContext): Promise<SourceCatalogItem[]> {
    const files = await listJsonFiles(this.outDir);
    const itemsBySourceId = new Map<string, SourceCatalogItem>();
    for (const file of files) {
      const data = JSON.parse(await readFile(file, "utf8")) as KorotkoFile;
      const cardsById = indexProductsBySourceId(data.items ?? []);
      const detailsById = indexProductsBySourceId(data.products ?? []);
      const sourceProductIds = new Set([...cardsById.keys(), ...detailsById.keys()]);
      for (const sourceProductId of sourceProductIds) {
        const rawProduct = detailsById.get(sourceProductId) ?? cardsById.get(sourceProductId);
        if (!rawProduct) continue;
        const card = cardsById.get(sourceProductId);
        const name = normalizeWhitespace(rawProduct.name) || normalizeWhitespace(card?.name) || deriveNameFromUrl(rawProduct.product_url);
        const product = mergeCardFields(rawProduct, card, name);
        const candidate: SourceCatalogItem = {
          sourceProductId,
          sourceUrl: product.product_url ?? null,
          name: product.name ?? sourceProductId,
          payload: {
            ...product,
            source: data.source,
            section: data.section,
            category: data.category,
            fetchedAt: data.source?.fetched_at,
            categoryMemberships: [{ section: data.section ?? {}, category: data.category ?? {} }],
            detailStatus: detailsById.has(sourceProductId) ? "complete" : "missing",
            city,
          } satisfies KorotkoPayload,
        };
        const existing = itemsBySourceId.get(sourceProductId);
        itemsBySourceId.set(sourceProductId, existing ? mergeCatalogItems(existing, candidate) : candidate);
      }
    }
    return [...itemsBySourceId.values()].sort((a, b) => a.sourceProductId.localeCompare(b.sourceProductId));
  }

  async fetchProductDetails(sourceProductId: string, city: CityContext): Promise<unknown> {
    const item = (await this.fetchCatalog(city)).find((x) => x.sourceProductId === sourceProductId);
    if (!item) {
      throw new Error(`Kuper product not found in Korotko export: ${sourceProductId}`);
    }
    return item.payload;
  }

  mapToRawSnapshot(input: unknown, city: CityContext): RawProductSnapshotInput {
    const product = input as KorotkoPayload;
    return {
      source: "korotko",
      retailerCode: this.retailerCode,
      sourceProductId: String(product.external_id ?? extractKuperId(product.product_url) ?? product.product_url),
      sourceUrl: product.product_url ?? null,
      cityId: city.cityId,
      referenceStoreCode: city.referenceStoreCode ?? null,
      payload: input,
      fetchedAt: product.fetchedAt ? new Date(product.fetchedAt) : new Date(),
    };
  }

  extractNormalizedFields(snapshot: RawProductSnapshotInput): NormalizedProductInput {
    const product = snapshot.payload as KorotkoPayload;
    const generalInfo = product.general_info ?? {};
    const brand =
      normalizeWhitespace(generalInfo["Бренд"] as string | undefined) ||
      extractBrandFromCollections(product.collections_line) ||
      null;
    const weight = normalizeWhitespace((generalInfo["Вес"] ?? generalInfo["Объем"]) as string | undefined);
    const storeName = normalizeWhitespace(product.store_name) || "METRO";

    return buildNormalizedProduct({
      rawSnapshot: snapshot,
      name: product.name ?? "Без названия",
      brand,
      packageText: weight,
      imageUrls: product.images?.length ? product.images : product.image ? [product.image] : [],
      ingredientsText: product.composition ?? null,
      marketingText: [product.description, product.collections_line].filter(Boolean).join(" "),
      nutrition: normalizeKorotkoNutrition(product.nutrition, product.source),
      // A product page's prose must not silently become nutrition. Korotko v2
      // stores per-100g provenance; older exports have no trusted basis.
      allowTextNutrition: false,
      priceValue: extractPriceRub(product.price_line ?? product.price_text),
      availability: "available",
      retailerName: storeName,
      referenceStoreName: storeName,
    });
  }
}

async function listJsonFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const result: string[] = [];
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      result.push(...(await listJsonFiles(path)));
    } else if (entry.isFile() && entry.name.endsWith(".json")) {
      result.push(path);
    }
  }
  return result;
}

function mergeCatalogItems(existing: SourceCatalogItem, candidate: SourceCatalogItem): SourceCatalogItem {
  const left = existing.payload as KorotkoPayload;
  const right = candidate.payload as KorotkoPayload;
  const [richer, fallback] = productScore(right) > productScore(left) ? [right, left] : [left, right];
  const product = mergeCardFields(richer, fallback, normalizeWhitespace(richer.name) || normalizeWhitespace(fallback.name));
  const memberships = mergeMemberships(left.categoryMemberships, right.categoryMemberships);
  return {
    sourceProductId: existing.sourceProductId,
    sourceUrl: product.product_url ?? existing.sourceUrl ?? candidate.sourceUrl,
    name: product.name ?? existing.name ?? candidate.name,
    payload: { ...fallback, ...richer, ...product, categoryMemberships: memberships } satisfies KorotkoPayload,
  };
}

function productScore(product: KorotkoPayload): number {
  return (
    (normalizeWhitespace(product.composition) ? 100 : 0) +
    (isTrustedNutrition(product.nutrition, product.source) ? 30 : 0) +
    (normalizeWhitespace(product.name) ? 2 : 0) +
    (product.images?.length ? 1 : 0)
  );
}

function mergeMemberships(
  first: KorotkoPayload["categoryMemberships"],
  second: KorotkoPayload["categoryMemberships"],
): Array<{ section: KorotkoCategory; category: KorotkoCategory }> {
  const seen = new Set<string>();
  return [...(first ?? []), ...(second ?? [])].filter((membership) => {
    const key = `${membership.section.slug ?? ""}/${membership.category.slug ?? ""}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function extractKuperId(url: string | null | undefined): string | null {
  const match = String(url ?? "").match(/\/products\/(\d+)/);
  return match?.[1] ?? null;
}

function readSourceProductId(product: KorotkoProduct): string | null {
  const id = product.external_id ?? extractKuperId(product.product_url) ?? product.product_url;
  return id ? String(id) : null;
}

function indexProductsBySourceId(products: KorotkoProduct[]): Map<string, KorotkoProduct> {
  const byId = new Map<string, KorotkoProduct>();
  for (const product of products) {
    const id = readSourceProductId(product);
    if (id) {
      byId.set(id, product);
    }
  }
  return byId;
}

function mergeCardFields(product: KorotkoProduct, card: KorotkoProduct | undefined, name: string | null): KorotkoProduct {
  const images = product.images?.length
    ? product.images
    : card?.images?.length
      ? card.images
      : product.image
        ? [product.image]
        : card?.image
          ? [card.image]
          : [];

  return {
    ...card,
    ...product,
    name: name ?? product.name ?? card?.name ?? null,
    composition: product.composition ?? card?.composition ?? null,
    description: product.description ?? card?.description ?? null,
    // The source envelope is validated when normalizing. Preserve the detail-page
    // value here rather than preferring an unverifiable card value.
    nutrition: product.nutrition ?? card?.nutrition ?? null,
    price_line: product.price_line ?? card?.price_line ?? card?.price_text ?? null,
    price_text: product.price_text ?? card?.price_text ?? null,
    image: product.image ?? card?.image ?? null,
    images,
  };
}

function deriveNameFromUrl(url: string | null | undefined): string | null {
  const slug = String(url ?? "").match(/\/products\/\d+-([^/?#]+)/)?.[1];
  return slug ? slug.replace(/-/g, " ") : null;
}

function normalizeKorotkoNutrition(
  nutrition: KorotkoNutrition | null | undefined,
  source: KorotkoSource | undefined,
): NormalizedNutritionInput | undefined {
  if (
    nutrition?.confidence === "conflict" &&
    (source?.extractor_version === "2.1" || source?.extractor_version === "2.2")
  ) {
    return {
      proteinPer100g: null,
      fatPer100g: null,
      carbsPer100g: null,
      kcalPer100g: null,
      confidence: "conflict",
      source: "korotko.v2.nutrition",
    };
  }
  if (!isTrustedNutrition(nutrition, source)) {
    return undefined;
  }
  const macros = {
    proteinPer100g: readNutritionNumber(nutrition.protein_g, 100),
    fatPer100g: readNutritionNumber(nutrition.fat_g, 100),
    carbsPer100g: readNutritionNumber(nutrition.carb_g, 100),
    kcalPer100g: readNutritionNumber(nutrition.kcal_per_100g, 1200),
  };
  const structuredConfidence = nutrition.confidence === "confirmed" ? "confirmed" : "likely";
  const result: NormalizedNutritionInput = {
    ...macros,
    confidence:
      structuredConfidence === "confirmed"
        ? resolveStructuredNutritionConfidence(macros)
        : hasAnyMacro(macros)
          ? "likely"
          : "unknown",
    source: "korotko.v2.nutrition",
  };
  return [result.proteinPer100g, result.fatPer100g, result.carbsPer100g, result.kcalPer100g].some((value) => value !== null)
    ? result
    : undefined;
}

function isTrustedNutrition(
  nutrition: KorotkoNutrition | null | undefined,
  source?: KorotkoSource,
): nutrition is KorotkoNutrition {
  if (
    !nutrition ||
    (source?.extractor_version !== "2.1" && source?.extractor_version !== "2.2") ||
    Number(nutrition.basis_g) !== 100 ||
    !nutrition.confidence ||
    nutrition.confidence === "unknown" ||
    nutrition.confidence === "conflict" ||
    nutrition.carbs_g !== null && nutrition.carbs_g !== undefined
  ) {
    return false;
  }
  return ([
    ["protein_g", nutrition.protein_g, 100],
    ["fat_g", nutrition.fat_g, 100],
    ["carb_g", nutrition.carb_g, 100],
    ["kcal_per_100g", nutrition.kcal_per_100g, 1200],
  ] as const).every(([field, value, maximum]) => hasTrustedFieldEvidence(nutrition, field, value, maximum));
}

function hasTrustedFieldEvidence(
  nutrition: KorotkoNutrition,
  field: KorotkoNutritionFieldName,
  value: number | string | null | undefined,
  maximum: number,
): boolean {
  if (value === null || value === undefined) {
    return true;
  }
  const evidence = nutrition.fields?.[field];
  if (
    !evidence ||
    !["general_info", "nutrition_text", "description"].includes(String(evidence.source ?? "")) ||
    evidence.confidence !== "confirmed" ||
    !String(evidence.raw_label ?? "").trim() ||
    !String(evidence.raw_text ?? "").trim()
  ) {
    return false;
  }
  const expected = readNutritionNumber(value, maximum);
  const recorded = readNutritionNumber(evidence.value, maximum);
  return expected !== null && recorded !== null && expected === recorded;
}

function readNutritionNumber(value: number | string | null | undefined, maximum: number): number | null {
  const parsed = typeof value === "number" ? (Number.isFinite(value) ? value : null) : parseDecimal(value);
  return parsed !== null && parsed >= 0 && parsed <= maximum ? parsed : null;
}
