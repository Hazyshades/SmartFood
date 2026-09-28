/**
 * Exports the seeded catalogue to a JSON snapshot the static web build can
 * serve without an API or a database.
 *
 * The snapshot is a fallback for deployments with no reachable backend, not a
 * second source of truth: it is regenerated from the same PostgreSQL rows the
 * API reads, and `npm run db:seed` remains the only way to produce that data.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Prisma, PrismaClient } from "@prisma/client";
import { filterQuerySchema, flagLabels, type IngredientFlagKey } from "@smartfood/shared";

const moduleDir = dirname(fileURLToPath(import.meta.url));
const defaultOutput = resolve(moduleDir, "..", "apps", "web", "public", "catalogue.json");
const CITY_ID = "moscow";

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
  nutrition: {
    proteinPer100g: number | null;
    fatPer100g: number | null;
    carbsPer100g: number | null;
    kcalPer100g: number | null;
    confidence: string;
  } | null;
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

/**
 * Prisma returns `Decimal` columns, which serialise to JSON as strings. The API
 * converts them on the way out; the snapshot must do the same or the UI calls
 * `.toFixed()` on a string and the whole page fails to render.
 */
function toNumber(value: Prisma.Decimal | number | string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const numeric = typeof value === "object" ? value.toNumber() : Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function freshness(observedAt: Date, maxAgeHours: number): SnapshotOffer["freshness"] {
  return (Date.now() - observedAt.getTime()) / 3_600_000 > maxAgeHours ? "stale" : "fresh";
}

export async function buildCatalogueSnapshot(
  prisma: PrismaClient,
  maxAgeHours = 72,
): Promise<CatalogueSnapshot> {
  const [products, retailers] = await Promise.all([
    prisma.product.findMany({
      include: {
        offers: { where: { cityId: CITY_ID }, orderBy: { priceValue: "asc" } },
        flags: true,
        nutrition: true,
        ingredients: true,
      },
    }),
    prisma.retailer.findMany({ orderBy: { code: "asc" } }),
  ]);

  return {
    cityId: CITY_ID,
    cityName: "Москва",
    generatedAt: new Date().toISOString(),
    retailers: retailers.map((r) => ({ code: r.code, name: r.name })),
    products: products.map((p) => ({
      id: p.id,
      name: p.name,
      brand: p.brand,
      packageText: p.packageText,
      imageUrl: (Array.isArray(p.imageUrls) ? (p.imageUrls as string[]) : [])[0] ?? null,
      nutrition: p.nutrition
        ? {
            proteinPer100g: toNumber(p.nutrition.proteinPer100g),
            fatPer100g: toNumber(p.nutrition.fatPer100g),
            carbsPer100g: toNumber(p.nutrition.carbsPer100g),
            kcalPer100g: toNumber(p.nutrition.kcalPer100g),
            confidence: p.nutrition.confidence,
          }
        : null,
      // The detail drawer reads the reason behind every check, so it ships
      // with the snapshot: without it the user sees a bare "?" next to each
      // flag. Only matchedTerms is capped, since it is the longest field.
      flags: p.flags.map((f) => ({
        key: f.flagKey,
        // The column holds only the key; the label lives in the shared map,
        // exactly as the API resolves it.
        label: flagLabels[f.flagKey as IngredientFlagKey] ?? f.flagKey,
        value: f.value,
        confidence: f.confidence,
        matchedTerms: Array.isArray(f.matchedTerms) ? (f.matchedTerms as string[]).slice(0, 4) : [],
        reason: f.reason ?? "",
      })),
      ingredientsText: p.ingredients?.rawText ?? null,
      searchText: p.searchText.slice(0, 400),
      offers: p.offers.map((o) => ({
        retailerCode: o.retailerCode,
        retailerName: o.retailerName,
        cityId: o.cityId,
        priceValue: toNumber(o.priceValue),
        priceCurrency: o.priceCurrency,
        availability: o.availability,
        sourceUrl: o.sourceUrl,
        observedAt: o.observedAt.toISOString(),
        freshness: freshness(o.observedAt, maxAgeHours),
      })),
    })),
  };
}

async function main(): Promise<void> {
  const output = process.argv[2] ? resolve(process.argv[2]) : defaultOutput;
  const prisma = new PrismaClient();
  try {
    const snapshot = await buildCatalogueSnapshot(prisma);
    // Guard the shape the client consumes: a Decimal left as a string here
    // becomes a blank page in the browser, not a visible error.
    const badPrice = snapshot.products.some((product) =>
      product.offers.some((offer) => typeof offer.priceValue === "string"),
    );
    if (badPrice) {
      throw new Error("snapshot contains a non-numeric priceValue");
    }
    await mkdir(dirname(output), { recursive: true });
    const json = JSON.stringify(snapshot);
    await writeFile(output, json, "utf-8");
    const parsed = filterQuerySchema.safeParse({ cityId: snapshot.cityId });
    if (!parsed.success) {
      throw new Error("shared filter schema rejected the snapshot city");
    }
    console.log(
      `Wrote ${snapshot.products.length} products to ${output} ` +
        `(${(json.length / 1024 / 1024).toFixed(2)} MB, ${snapshot.retailers.length} retailers)`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
