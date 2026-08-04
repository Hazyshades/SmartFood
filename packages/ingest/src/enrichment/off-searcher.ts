import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { normalizeForSearch } from "../normalization/text.js";
import type { BarcodeCandidate } from "./barcode-matcher.js";

export interface SearcherInput {
  name: string;
  brand: string | null;
}

export interface OpenFoodFactsSearcher {
  /** Return zero or more candidates ordered by descending source relevance. */
  search(input: SearcherInput): Promise<BarcodeCandidate[]>;
}

export interface FixtureOffSearcherOptions {
  /** Directory holding `<slug>.json` files, one per query. */
  fixturesDir: string;
}

/**
 * Fixture-based searcher used in unit tests and CI. Looks up
 * `<fixturesDir>/<slug>.json` where slug is a stable digest of the query;
 * missing fixture returns an empty candidate list.
 */
export class FixtureOffSearcher implements OpenFoodFactsSearcher {
  constructor(private readonly options: FixtureOffSearcherOptions) {}

  async search(input: SearcherInput): Promise<BarcodeCandidate[]> {
    const slug = fixtureSlug(input);
    const path = join(this.options.fixturesDir, `${slug}.json`);
    if (!existsSync(path)) {
      return [];
    }
    const raw = await readFile(path, "utf-8");
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(isBarcodeCandidate);
  }
}

export interface LiveOffSearcherOptions {
  fetchImpl?: typeof fetch;
  userAgent?: string;
  pageSize?: number;
}

/**
 * Live searcher hitting Open Food Facts v2 search. Not exercised in unit tests
 * (network); production callers can compose an in-memory rate limiter around
 * `fetchImpl`.
 */
export class LiveOffSearcher implements OpenFoodFactsSearcher {
  private readonly fetchImpl: typeof fetch;
  private readonly userAgent: string;
  private readonly pageSize: number;

  constructor(options: LiveOffSearcherOptions = {}) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.userAgent = options.userAgent
      ?? process.env.OPEN_FOOD_FACTS_USER_AGENT
      ?? "SmartFood/0.1 (set OPEN_FOOD_FACTS_USER_AGENT)";
    this.pageSize = options.pageSize ?? 5;
  }

  async search(input: SearcherInput): Promise<BarcodeCandidate[]> {
    const params = new URLSearchParams({
      search_terms: input.name,
      page_size: String(this.pageSize),
      fields: "code,product_name,brands,quantity",
      json: "1",
    });
    if (input.brand) {
      params.set("brands_tags", input.brand);
    }
    const url = `https://world.openfoodfacts.org/api/v2/search?${params.toString()}`;
    const response = await this.fetchImpl(url, {
      headers: {
        "User-Agent": this.userAgent,
        Accept: "application/json",
      },
    });
    if (!response.ok) {
      return [];
    }
    const payload = (await response.json()) as { products?: unknown };
    if (!payload || !Array.isArray(payload.products)) {
      return [];
    }
    return payload.products.map(mapOffProduct).filter(isBarcodeCandidate);
  }
}

export function fixtureSlug(input: SearcherInput): string {
  const name = normalizeForSearch(input.name).replace(/\s+/g, "-");
  const brand = normalizeForSearch(input.brand ?? "").replace(/\s+/g, "-");
  return brand ? `${brand}__${name}` : name;
}

function mapOffProduct(entry: unknown): BarcodeCandidate | null {
  if (!entry || typeof entry !== "object") {
    return null;
  }
  const record = entry as Record<string, unknown>;
  const barcode = typeof record.code === "string" ? record.code : null;
  const name = typeof record.product_name === "string" ? record.product_name : null;
  if (!barcode || !name) {
    return null;
  }
  return {
    barcode,
    name,
    brand: typeof record.brands === "string" && record.brands ? record.brands : null,
    packageText: typeof record.quantity === "string" && record.quantity ? record.quantity : null,
  };
}

function isBarcodeCandidate(value: unknown): value is BarcodeCandidate {
  if (!value || typeof value !== "object") {
    return false;
  }
  const record = value as Record<string, unknown>;
  return typeof record.barcode === "string"
    && typeof record.name === "string"
    && (record.brand === null || typeof record.brand === "string")
    && (record.packageText === null || typeof record.packageText === "string");
}
