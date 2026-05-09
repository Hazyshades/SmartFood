import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { RetailerCode } from "@smartfood/shared";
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

interface KorotkoFile {
  source?: { retailer?: string; fetched_at?: string };
  section?: unknown;
  category?: unknown;
  items?: KorotkoProduct[];
  products?: KorotkoProduct[];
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
  protein_g?: number | string | null;
  fat_g?: number | string | null;
  carb_g?: number | string | null;
  carbs_g?: number | string | null;
  kcal_per_100g?: number | string | null;
}

export class KuperKorotkoAdapter implements RetailerAdapter {
  readonly retailerCode: RetailerCode = "metro";
  readonly retailerName = "METRO";

  constructor(private readonly outDir: string) {}

  async fetchCatalog(city: CityContext): Promise<SourceCatalogItem[]> {
    const files = await listJsonFiles(this.outDir);
    const items: SourceCatalogItem[] = [];
    for (const file of files) {
      const data = JSON.parse(await readFile(file, "utf8")) as KorotkoFile;
      const cardsById = indexProductsBySourceId(data.items ?? []);
      const products = data.products?.length ? data.products : data.items ?? [];
      for (const rawProduct of products) {
        const sourceProductId = readSourceProductId(rawProduct);
        if (!sourceProductId) {
          continue;
        }
        const card = cardsById.get(sourceProductId);
        const name = normalizeWhitespace(rawProduct.name) || normalizeWhitespace(card?.name) || deriveNameFromUrl(rawProduct.product_url);
        const product = mergeCardFields(rawProduct, card, name);
        items.push({
          sourceProductId: String(sourceProductId),
          sourceUrl: product.product_url ?? null,
          name: product.name ?? sourceProductId,
          payload: {
            ...product,
            source: data.source,
            section: data.section,
            category: data.category,
            fetchedAt: data.source?.fetched_at,
            city,
          },
        });
      }
    }
    return items;
  }

  async fetchProductDetails(sourceProductId: string, city: CityContext): Promise<unknown> {
    const item = (await this.fetchCatalog(city)).find((x) => x.sourceProductId === sourceProductId);
    if (!item) {
      throw new Error(`Kuper product not found in Korotko export: ${sourceProductId}`);
    }
    return item.payload;
  }

  mapToRawSnapshot(input: unknown, city: CityContext): RawProductSnapshotInput {
    const product = input as KorotkoProduct & { fetchedAt?: string };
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
    const product = snapshot.payload as KorotkoProduct;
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
      nutrition: normalizeKorotkoNutrition(product.nutrition),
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

function normalizeKorotkoNutrition(nutrition: KorotkoNutrition | null | undefined): NormalizedNutritionInput | undefined {
  if (!nutrition || typeof nutrition !== "object") {
    return undefined;
  }
  const result: NormalizedNutritionInput = {
    proteinPer100g: readNutritionNumber(nutrition.protein_g),
    fatPer100g: readNutritionNumber(nutrition.fat_g),
    carbsPer100g: readNutritionNumber(nutrition.carb_g ?? nutrition.carbs_g),
    kcalPer100g: readNutritionNumber(nutrition.kcal_per_100g),
    confidence: "confirmed",
    source: "korotko.nutrition",
  };

  return [result.proteinPer100g, result.fatPer100g, result.carbsPer100g, result.kcalPer100g].some((value) => value !== null)
    ? result
    : undefined;
}

function readNutritionNumber(value: number | string | null | undefined): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  return parseDecimal(value);
}
