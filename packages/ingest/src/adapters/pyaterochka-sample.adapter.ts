import { readFile } from "node:fs/promises";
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

interface FivekaResult {
  payload?: FivekaProduct;
  source_page_url?: string;
  url?: string;
  sap_code?: string;
}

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

export class PyaterochkaSampleAdapter implements RetailerAdapter {
  readonly retailerCode: RetailerCode = "pyaterochka";
  readonly retailerName = "Пятёрочка";

  constructor(private readonly samplePath: string) {}

  async fetchCatalog(_city: CityContext): Promise<SourceCatalogItem[]> {
    const sample = JSON.parse(await readFile(this.samplePath, "utf8")) as FivekaResult;
    const product = sample.payload;
    if (!product?.plu || !product.name) {
      return [];
    }
    return [
      {
        sourceProductId: String(product.plu),
        sourceUrl: sample.source_page_url ?? sample.url ?? null,
        name: product.name,
        payload: sample,
      },
    ];
  }

  async fetchProductDetails(sourceProductId: string, city: CityContext): Promise<unknown> {
    const item = (await this.fetchCatalog(city)).find((x) => x.sourceProductId === sourceProductId);
    if (!item) {
      throw new Error(`5ka sample product not found: ${sourceProductId}`);
    }
    return item.payload;
  }

  mapToRawSnapshot(input: unknown, city: CityContext): RawProductSnapshotInput {
    const result = input as FivekaResult;
    const product = result.payload ?? {};
    return {
      source: "5ka-api-sample",
      retailerCode: this.retailerCode,
      sourceProductId: String(product.plu),
      sourceUrl: result.source_page_url ?? result.url ?? null,
      cityId: city.cityId,
      referenceStoreCode: result.sap_code ?? city.referenceStoreCode ?? null,
      payload: input,
      fetchedAt: new Date(),
    };
  }

  extractNormalizedFields(snapshot: RawProductSnapshotInput): NormalizedProductInput {
    const result = snapshot.payload as FivekaResult;
    const product = result.payload ?? {};
    const attributes = product.attributes ?? [];
    const brand = findAttribute(attributes, "Бренд");
    const images = [...(product.image_links?.normal ?? []), ...(product.image_links?.small ?? [])];
    const priceValue = parseDecimal(product.prices?.find((x) => x.placement_type === "regular_primary")?.value ?? product.prices?.[0]?.value);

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
      availability: product.is_available === false ? "unavailable" : "available",
      retailerName: this.retailerName,
      referenceStoreName: normalizeWhitespace(snapshot.referenceStoreCode) || null,
    });
  }
}

function findAttribute(attributes: FivekaProduct["attributes"], name: string): string | null {
  const attr = attributes?.find((x) => normalizeWhitespace(x.name).toLowerCase() === name.toLowerCase());
  if (!attr?.value) {
    return null;
  }
  return normalizeWhitespace([attr.value, attr.uom].filter(Boolean).join(" "));
}
