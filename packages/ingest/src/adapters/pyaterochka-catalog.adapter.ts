import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import type { RetailerCode } from "@smartfood/shared";
import type {
  CityContext,
  NormalizedProductInput,
  RawProductSnapshotInput,
  RetailerAdapter,
  SourceCatalogItem,
} from "../types.js";
import { buildNormalizedProduct } from "../normalization/product.js";
import { nutritionFrom5kaNutrients } from "../normalization/nutrition.js";
import { normalizeWhitespace, parseDecimal } from "../normalization/text.js";

interface FivekaProduct {
  plu?: number | string;
  name?: string;
  image_links?: { small?: string[]; normal?: string[] };
  prices?: Array<{ value?: string; placement_type?: string }>;
  property_clarification?: string;
  description?: string;
  nutrients?: unknown[];
  attributes?: Array<{ name?: string; value?: string; uom?: string | null }>;
  ingredients?: string;
  is_available?: boolean;
}

interface FivekaProductEnvelope {
  status?: number;
  ok?: boolean;
  url?: string;
  payload?: FivekaProduct;
  source_page_url?: string;
  sap_code?: string;
}

interface FivekaCategory {
  id?: string | number;
  name?: string;
  slug?: string;
}

interface FivekaCatalogBatch {
  source?: string;
  fetched_at?: string;
  sap_code?: string;
  category?: FivekaCategory;
  products?: FivekaProductEnvelope[];
}

interface FivekaCatalogManifest {
  source?: string;
  cityId?: string;
  sap_code?: string;
  fetchedAt?: string;
}

interface FivekaCatalogPayload extends FivekaProductEnvelope {
  source?: string;
  fetchedAt?: string;
  sap_code?: string;
  categoryMemberships?: FivekaCategory[];
}

export class PyaterochkaCatalogAdapter implements RetailerAdapter {
  readonly retailerCode: RetailerCode = "pyaterochka";
  readonly retailerName = "Пятёрочка";

  constructor(private readonly outDir: string) {}

  async fetchCatalog(_city: CityContext): Promise<SourceCatalogItem[]> {
    const manifest = await this.readManifest();
    const files = await listJsonFiles(this.outDir);
    const itemsByPlu = new Map<string, SourceCatalogItem>();

    for (const file of files) {
      const normalized = file.replace(/\\/g, "/");
      if (normalized.endsWith("/manifest.json")) {
        continue;
      }
      const data = JSON.parse(await readFile(file, "utf8")) as FivekaCatalogBatch;
      const fetchedAt = data.fetched_at ?? manifest?.fetchedAt;
      const sapCode = data.sap_code ?? manifest?.sap_code;
      for (const envelope of data.products ?? []) {
        const product = envelope.payload;
        if (!product?.plu || !product.name) {
          continue;
        }
        const sourceProductId = String(product.plu);
        const candidate: SourceCatalogItem = {
          sourceProductId,
          sourceUrl: envelope.source_page_url ?? envelope.url ?? null,
          name: product.name,
          payload: {
            ...envelope,
            source: data.source ?? manifest?.source ?? "5ka-catalog-export",
            fetchedAt,
            sap_code: envelope.sap_code ?? sapCode,
            categoryMemberships: data.category ? [data.category] : [],
          } satisfies FivekaCatalogPayload,
        };
        const existing = itemsByPlu.get(sourceProductId);
        itemsByPlu.set(sourceProductId, existing ? mergeCatalogItems(existing, candidate) : candidate);
      }
    }

    return [...itemsByPlu.values()].sort((a, b) => a.sourceProductId.localeCompare(b.sourceProductId));
  }

  async fetchProductDetails(sourceProductId: string, city: CityContext): Promise<unknown> {
    const item = (await this.fetchCatalog(city)).find((x) => x.sourceProductId === sourceProductId);
    if (!item) {
      throw new Error(`5ka catalog product not found: ${sourceProductId}`);
    }
    return item.payload;
  }

  mapToRawSnapshot(input: unknown, city: CityContext): RawProductSnapshotInput {
    const result = input as FivekaCatalogPayload;
    const product = result.payload ?? {};
    return {
      source: result.source ?? "5ka-catalog-export",
      retailerCode: this.retailerCode,
      sourceProductId: String(product.plu),
      sourceUrl: result.source_page_url ?? result.url ?? null,
      cityId: city.cityId,
      referenceStoreCode: result.sap_code ?? city.referenceStoreCode ?? null,
      payload: input,
      fetchedAt: result.fetchedAt ? new Date(result.fetchedAt) : new Date(),
    };
  }

  extractNormalizedFields(snapshot: RawProductSnapshotInput): NormalizedProductInput {
    const result = snapshot.payload as FivekaCatalogPayload;
    const product = result.payload ?? {};
    const attributes = product.attributes ?? [];
    const brand = findAttribute(attributes, "Бренд");
    const images = [...(product.image_links?.normal ?? []), ...(product.image_links?.small ?? [])];
    const priceValue = parseDecimal(
      product.prices?.find((x) => x.placement_type === "regular_primary")?.value ?? product.prices?.[0]?.value,
    );

    return buildNormalizedProduct({
      rawSnapshot: snapshot,
      name: product.name ?? "Без названия",
      brand,
      packageText: product.property_clarification ?? findAttribute(attributes, "Вес"),
      imageUrls: images,
      ingredientsText: product.ingredients ?? null,
      marketingText: product.description ?? null,
      nutrition: nutritionFrom5kaNutrients(product.nutrients),
      priceValue,
      availability:
        product.is_available === false ? "unavailable" : product.is_available === true ? "available" : "unknown",
      retailerName: this.retailerName,
      referenceStoreName: normalizeWhitespace(snapshot.referenceStoreCode) || null,
    });
  }

  private async readManifest(): Promise<FivekaCatalogManifest | null> {
    try {
      const manifestPath = join(this.outDir, "manifest.json");
      const info = await stat(manifestPath);
      if (!info.isFile()) {
        return null;
      }
      return JSON.parse(await readFile(manifestPath, "utf8")) as FivekaCatalogManifest;
    } catch {
      return null;
    }
  }
}

async function listJsonFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listJsonFiles(full)));
      continue;
    }
    if (entry.isFile() && entry.name.toLowerCase().endsWith(".json")) {
      files.push(full);
    }
  }
  return files.sort();
}

function mergeCatalogItems(existing: SourceCatalogItem, candidate: SourceCatalogItem): SourceCatalogItem {
  const left = existing.payload as FivekaCatalogPayload;
  const right = candidate.payload as FivekaCatalogPayload;
  const memberships = mergeMemberships(left.categoryMemberships, right.categoryMemberships);
  const preferRight = productScore(right) >= productScore(left);
  const chosen = preferRight ? right : left;
  return {
    sourceProductId: existing.sourceProductId,
    sourceUrl: chosen.source_page_url ?? chosen.url ?? existing.sourceUrl,
    name: chosen.payload?.name ?? existing.name,
    payload: {
      ...chosen,
      categoryMemberships: memberships,
      fetchedAt: chosen.fetchedAt ?? left.fetchedAt ?? right.fetchedAt,
      sap_code: chosen.sap_code ?? left.sap_code ?? right.sap_code,
    } satisfies FivekaCatalogPayload,
  };
}

function mergeMemberships(
  first: FivekaCategory[] | undefined,
  second: FivekaCategory[] | undefined,
): FivekaCategory[] {
  const merged = new Map<string, FivekaCategory>();
  for (const membership of [...(first ?? []), ...(second ?? [])]) {
    const key = String(membership.id ?? membership.slug ?? membership.name ?? JSON.stringify(membership));
    if (!merged.has(key)) {
      merged.set(key, membership);
    }
  }
  return [...merged.values()];
}

function productScore(product: FivekaCatalogPayload): number {
  const payload = product.payload ?? {};
  return (
    (payload.ingredients ? 4 : 0) +
    (payload.nutrients?.length ? 2 : 0) +
    (payload.attributes?.length ? 1 : 0) +
    (payload.description ? 1 : 0)
  );
}

function findAttribute(attributes: FivekaProduct["attributes"], name: string): string | null {
  const attr = attributes?.find((x) => normalizeWhitespace(x.name).toLowerCase() === name.toLowerCase());
  if (!attr?.value) {
    return null;
  }
  return normalizeWhitespace([attr.value, attr.uom].filter(Boolean).join(" "));
}
