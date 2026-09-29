/**
 * Serves the catalogue API straight from the checked-in scraper output.
 *
 * `npm run dev:api` needs Postgres; this does not. It runs the real ingestion
 * adapters over `pyaterochka/out` and `Korotko/out` and answers the same `/v1`
 * contract, so the web app can be worked on without Docker.
 *
 * The trust rules are NOT relaxed. Products that fail the adapter's nutrition
 * provenance gate are served with `confidence: "unknown"` and null macros, the
 * same way the real API would serve them. This is a data-fidelity tool, not a
 * demo-data generator.
 *
 *   npm run dev:api:local
 */
import { createServer } from "node:http";
import { resolve } from "node:path";
import {
  createDefaultAdapters,
  loadNormalizedProducts,
  type NormalizedProductInput,
} from "@smartfood/ingest";
import {
  DEFAULT_OFFER_FRESHNESS_MAX_AGE_HOURS,
  resolveOfferFreshness,
  type IngredientFlagKey,
  type ProductCardDto,
  type ProductDetailDto,
  type ProductOfferDto,
  type RetailerCode,
} from "@smartfood/shared";

const PORT = Number(process.env.PORT ?? 3100);
const CITY_ID = "moscow";
const CITY_NAME = "Москва";
const MAX_PAGE_SIZE = 100;

const dataRoot = process.env.SMARTFOOD_DATA_ROOT
  ? resolve(process.env.SMARTFOOD_DATA_ROOT)
  : resolve(process.cwd());

const raw = await loadNormalizedProducts(createDefaultAdapters(dataRoot), {
  cityId: CITY_ID,
  cityName: CITY_NAME,
  referenceStoreCode: "metro-default",
  referenceStoreName: "METRO reference store",
});

const RETAILER_NAMES: Record<RetailerCode, string> = {
  kuper: "Купер",
  metro: "METRO reference store",
  pyaterochka: "Пятёрочка",
  magnit: "Магнит",
  vkusvill: "ВкусВилл",
  dixy: "Дикси",
};

/**
 * The exporter occasionally hands back something that is not a product photo:
 * a reserved placeholder host, or the retailer's own share logo captured as a
 * fallback. Both load successfully and both are wrong, so they are dropped
 * here and the UI falls back to the monogram.
 */
const PLACEHOLDER_IMAGE_HOSTS = new Set(["cdn.example", "example.com", "example.test", "example.org"]);
const SITE_ASSET_PATH = /\/(logo|og-image|placeholder|default[-_]?image)[-._/]/i;

function usableImageUrl(urls: readonly string[]): string | null {
  for (const url of urls) {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      continue;
    }
    if (PLACEHOLDER_IMAGE_HOSTS.has(parsed.hostname)) continue;
    if (SITE_ASSET_PATH.test(parsed.pathname)) continue;
    return url;
  }
  return null;
}

function toOffer(product: NormalizedProductInput): ProductOfferDto {
  const observedAt = product.offer.observedAt.toISOString();
  return {
    retailerCode: product.offer.retailerCode,
    retailerName: product.offer.retailerName ?? RETAILER_NAMES[product.offer.retailerCode],
    cityId: product.offer.cityId,
    priceValue: product.offer.priceValue,
    priceCurrency: product.offer.priceCurrency,
    availability:
      product.offer.availability === "available"
        ? "В наличии"
        : product.offer.availability === "unavailable"
          ? "Нет в наличии"
          : "Неизвестно",
    sourceUrl: product.offer.sourceUrl,
    observedAt,
    freshness: resolveOfferFreshness(observedAt, { maxAgeHours: DEFAULT_OFFER_FRESHNESS_MAX_AGE_HOURS }),
  };
}

function toCard(product: NormalizedProductInput): ProductCardDto {
  const anyMacro =
    product.nutrition.proteinPer100g !== null ||
    product.nutrition.fatPer100g !== null ||
    product.nutrition.carbsPer100g !== null ||
    product.nutrition.kcalPer100g !== null;

  return {
    id: `${product.source}:${product.sourceProductId}`,
    name: product.name,
    brand: product.brand,
    packageText: product.packageText,
    imageUrl: usableImageUrl(product.imageUrls),
    nutrition: anyMacro
      ? {
          proteinPer100g: product.nutrition.proteinPer100g,
          fatPer100g: product.nutrition.fatPer100g,
          carbsPer100g: product.nutrition.carbsPer100g,
          kcalPer100g: product.nutrition.kcalPer100g,
          confidence: product.nutrition.confidence,
        }
      : null,
    flags: product.flags,
    bestOffer: toOffer(product),
  };
}

const cards: ProductCardDto[] = raw.map(toCard);
const byId = new Map(raw.map((p, i) => [cards[i].id, p] as const));

const details = new Map<string, ProductDetailDto>();
for (const product of raw) {
  const card = toCard(product);
  details.set(card.id, {
    ...card,
    barcode: product.barcode,
    ingredientsText: product.ingredientsText,
    offers: [toOffer(product)],
    sourceUrls: product.sourceUrl ? [product.sourceUrl] : [],
  });
}

const CITIES = [{ id: CITY_ID, name: CITY_NAME, timezone: "Europe/Moscow" }];

const presentRetailers = new Set(raw.map((p) => p.offer.retailerCode));
const RETAILERS = (Object.keys(RETAILER_NAMES) as RetailerCode[]).map((code) => ({
  code,
  name: RETAILER_NAMES[code],
  hasData: presentRetailers.has(code),
}));

const FLAG_LABELS: Record<IngredientFlagKey, string> = {
  contains_palm_oil: "Пальмовое масло",
  contains_added_sugar: "Добавленный сахар",
  contains_sweetener: "Подсластитель",
  contains_gluten: "Глютен",
};

const PRESETS = [
  {
    slug: "high-protein",
    name: "Белок",
    description: "Не меньше 15 г белка на 100 г",
    includeFlags: [] as IngredientFlagKey[],
    excludeFlags: [] as IngredientFlagKey[],
    minProteinPer100g: 15,
    maxCarbsPer100g: null,
  },
  {
    slug: "no-added-sugar",
    name: "Без сахара",
    description: "Без добавленного сахара",
    includeFlags: [] as IngredientFlagKey[],
    excludeFlags: ["contains_added_sugar"] as IngredientFlagKey[],
    minProteinPer100g: null,
    maxCarbsPer100g: null,
  },
];

const FILTERS = {
  flags: (Object.keys(FLAG_LABELS) as IngredientFlagKey[]).map((key) => ({ key, label: FLAG_LABELS[key] })),
  presets: PRESETS,
};

const num = (v: string | null): number => {
  const parsed = Number(v);
  return Number.isFinite(parsed) ? parsed : 0;
};

function hasFlag(card: ProductCardDto, key: IngredientFlagKey, want: boolean): boolean {
  return card.flags.some((f) => f.key === key && f.value === want);
}

function listProducts(params: URLSearchParams) {
  const q = (params.get("q") ?? "").trim().toLowerCase();
  const preset = PRESETS.find((p) => p.slug === params.get("dietPreset"));
  const minProtein = num(params.get("minProteinPer100g"));
  const retailers = params.getAll("retailers") as RetailerCode[];
  const excludeFlags = params.getAll("excludeFlags") as IngredientFlagKey[];
  const includeFlags = params.getAll("includeFlags") as IngredientFlagKey[];

  const strict = Boolean(preset) || excludeFlags.length > 0 || minProtein > 0 || includeFlags.length > 0;

  let items = cards.filter((card) => {
    if (q) {
      const haystack = `${card.name} ${card.brand ?? ""} ${card.packageText ?? ""}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    if (retailers.length && !retailers.includes(card.bestOffer?.retailerCode ?? ("" as RetailerCode))) {
      return false;
    }
    for (const flag of excludeFlags) if (hasFlag(card, flag, true)) return false;
    for (const flag of includeFlags) if (!hasFlag(card, flag, true)) return false;
    if (minProtein > 0) {
      const protein = card.nutrition?.proteinPer100g ?? null;
      if (protein === null || protein < minProtein) return false;
    }
    if (preset) {
      if (preset.minProteinPer100g) {
        const protein = card.nutrition?.proteinPer100g ?? null;
        if (protein === null || protein < preset.minProteinPer100g) return false;
      }
      for (const flag of preset.excludeFlags) if (hasFlag(card, flag, true)) return false;
      for (const flag of preset.includeFlags) if (!hasFlag(card, flag, true)) return false;
    }
    // Strict mode is what the UI promises: unknown composition or nutrition
    // does not survive an active health filter.
    if (strict && (card.nutrition === null || !card.ingredientsText)) return false;
    return true;
  });

  const sort = params.get("sort");
  if (sort === "protein_desc") {
    items = [...items].sort(
      (a, b) => (b.nutrition?.proteinPer100g ?? -1) - (a.nutrition?.proteinPer100g ?? -1),
    );
  } else if (sort === "price_asc") {
    items = [...items].sort(
      (a, b) => (a.bestOffer?.priceValue ?? Infinity) - (b.bestOffer?.priceValue ?? Infinity),
    );
  } else if (sort === "name_asc") {
    items = [...items].sort((a, b) => a.name.localeCompare(b.name, "ru"));
  }

  const page = Math.max(1, num(params.get("page")) || 1);
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, num(params.get("pageSize")) || 48));
  const start = (page - 1) * pageSize;

  return { items: items.slice(start, start + pageSize), page, pageSize, total: items.length };
}

const sendJson = (res: import("node:http").ServerResponse, body: unknown) => {
  res.writeHead(200, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "cache-control": "no-store",
  });
  res.end(JSON.stringify(body));
};

createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
  const route = url.pathname.replace(/^\/v1\//, "");

  if (route === "cities") return sendJson(res, CITIES);
  if (route === "filters") return sendJson(res, FILTERS);
  if (route === "retailers") return sendJson(res, RETAILERS);
  if (route === "products") return sendJson(res, listProducts(url.searchParams));
  if (route.startsWith("products/")) {
    const id = decodeURIComponent(route.slice("products/".length));
    const detail = details.get(id);
    if (detail) return sendJson(res, detail);
    res.writeHead(404, { "content-type": "application/json" });
    return res.end("{}");
  }
  res.writeHead(404, { "content-type": "text/plain" });
  res.end("not found");
}).listen(PORT, "127.0.0.1", () => {
  const withNutrition = cards.filter((c) => c.nutrition !== null).length;
  const withPrice = cards.filter((c) => c.bestOffer?.priceValue != null).length;
  console.log(`catalogue API on http://127.0.0.1:${PORT}/v1`);
  console.log(`  products        ${cards.length}`);
  console.log(`  with price      ${withPrice}`);
  console.log(`  with nutrition  ${withNutrition}`);
  console.log(`  with image      ${cards.filter((c) => c.imageUrl).length}`);
  console.log(`  retailers       ${RETAILERS.filter((r) => r.hasData).map((r) => r.name).join(", ")}`);
});
