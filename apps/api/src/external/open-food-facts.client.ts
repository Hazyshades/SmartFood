import { Inject, Injectable } from "@nestjs/common";
import type { ExternalProductDto, NutritionDto } from "@smartfood/shared";

/**
 * Raw OFF v2 product payload we depend on. Fields are intentionally optional
 * because upstream returns partial products; mapper below is defensive.
 */
interface RawOffProduct {
  code?: unknown;
  product?: {
    code?: unknown;
    product_name?: unknown;
    product_name_ru?: unknown;
    brands?: unknown;
    image_front_url?: unknown;
    image_url?: unknown;
    ingredients_text?: unknown;
    ingredients_text_ru?: unknown;
    nutriments?: Record<string, unknown>;
  };
  status?: unknown;
}

/**
 * Injection token for the fetch implementation. A bare `fetchImpl: typeof fetch
 * = fetch` constructor parameter looks injectable to TypeScript but not to
 * Nest: the emitted param type is `Function`, which resolves to nothing, and
 * the API fails to boot with UnknownDependenciesException.
 */
export const OPEN_FOOD_FACTS_FETCH = "OPEN_FOOD_FACTS_FETCH";

@Injectable()
export class OpenFoodFactsClient {
  private readonly userAgent =
    process.env.OPEN_FOOD_FACTS_USER_AGENT ?? "SmartFood/0.1 (set OPEN_FOOD_FACTS_USER_AGENT)";

  constructor(@Inject(OPEN_FOOD_FACTS_FETCH) private readonly fetchImpl: typeof fetch) {}

  async fetchByBarcode(barcode: string): Promise<ExternalProductDto | null> {
    const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json`;
    const response = await this.fetchImpl(url, {
      headers: {
        "User-Agent": this.userAgent,
        Accept: "application/json",
      },
    });
    if (!response.ok) {
      return null;
    }
    const payload = (await response.json()) as RawOffProduct | null;
    return toExternalProduct(barcode, payload);
  }
}

/**
 * Pure mapper — exported so unit tests can feed fixture payloads without a
 * network round-trip. Returns `null` when the OFF payload does not describe
 * a usable product (status != 1 or no name).
 */
export function toExternalProduct(barcode: string, payload: RawOffProduct | null): ExternalProductDto | null {
  if (!payload || payload.status !== 1 || !payload.product) {
    return null;
  }
  const product = payload.product;
  const name = readString(product.product_name_ru) ?? readString(product.product_name);
  if (!name) {
    return null;
  }
  const nutrition = readNutrition(product.nutriments);
  return {
    source: "openfoodfacts",
    barcode,
    name,
    brand: readString(product.brands),
    imageUrl: readString(product.image_front_url) ?? readString(product.image_url),
    ingredientsText: readString(product.ingredients_text_ru) ?? readString(product.ingredients_text),
    nutrition,
    sourceUrl: `https://world.openfoodfacts.org/product/${encodeURIComponent(barcode)}`,
  };
}

function readString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function readNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string") {
    const parsed = Number.parseFloat(value.replace(",", "."));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function readNutrition(source: Record<string, unknown> | undefined): NutritionDto | null {
  if (!source) {
    return null;
  }
  const protein = readNumber(source["proteins_100g"]);
  const fat = readNumber(source["fat_100g"]);
  const carbs = readNumber(source["carbohydrates_100g"]);
  const kcal = readNumber(source["energy-kcal_100g"]);
  if (protein === null && fat === null && carbs === null && kcal === null) {
    return null;
  }
  return {
    proteinPer100g: protein,
    fatPer100g: fat,
    carbsPer100g: carbs,
    kcalPer100g: kcal,
    // OFF data quality varies wildly; never call it confirmed.
    confidence: "likely",
  };
}
