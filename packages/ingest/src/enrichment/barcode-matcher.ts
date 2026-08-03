import { normalizeForSearch } from "../normalization/text.js";

/**
 * Product signature we already have locally; enough to score against
 * a candidate returned by any external barcode source.
 */
export interface CatalogProductSignature {
  productId: string;
  name: string;
  brand: string | null;
  packageText: string | null;
}

/**
 * Minimal shape of an Open Food Facts candidate consumed by the matcher.
 * Matcher stays source-agnostic — a JSON fixture and a live HTTP result feed
 * the same struct.
 */
export interface BarcodeCandidate {
  barcode: string;
  name: string;
  brand: string | null;
  packageText: string | null;
}

export interface BarcodeMatchResult {
  barcode: string;
  score: number;
}

export interface BarcodeMatcherOptions {
  /** Total score threshold; below it, no match is returned. */
  minScore?: number;
  /** Minimum score gap between the best and second-best candidate. */
  minDelta?: number;
}

export const DEFAULT_MIN_SCORE = 0.6;
export const DEFAULT_MIN_DELTA = 0.1;

/**
 * Pure, deterministic fuzzy match. Returns the best candidate barcode iff
 * (1) score ≥ `minScore` and (2) the gap to the runner-up ≥ `minDelta`.
 * Otherwise returns `null`. No network access; no I/O.
 */
export function matchBarcodeCandidates(
  product: CatalogProductSignature,
  candidates: readonly BarcodeCandidate[],
  options: BarcodeMatcherOptions = {},
): BarcodeMatchResult | null {
  if (candidates.length === 0) {
    return null;
  }
  const minScore = options.minScore ?? DEFAULT_MIN_SCORE;
  const minDelta = options.minDelta ?? DEFAULT_MIN_DELTA;

  const scored = candidates
    .map((candidate) => ({ candidate, score: scoreCandidate(product, candidate) }))
    .sort((a, b) => b.score - a.score);

  const best = scored[0];
  if (!best || best.score < minScore) {
    return null;
  }

  const runnerUp = scored[1];
  if (runnerUp && best.score - runnerUp.score < minDelta) {
    return null;
  }

  return { barcode: best.candidate.barcode, score: roundTo(best.score, 4) };
}

/**
 * Weighted score: name Jaccard (0.5) + brand Jaccard (0.3) + package match (0.2).
 * Kept exported so tests and CLI reporting can print per-candidate breakdowns.
 */
export function scoreCandidate(product: CatalogProductSignature, candidate: BarcodeCandidate): number {
  const nameScore = jaccard(tokenize(product.name), tokenize(candidate.name));
  const brandScore = product.brand && candidate.brand
    ? jaccard(tokenize(product.brand), tokenize(candidate.brand))
    : 0;
  const packageScore = matchPackage(product.packageText, candidate.packageText);
  return nameScore * 0.5 + brandScore * 0.3 + packageScore * 0.2;
}

/**
 * Tokenizer: lowercase, Cyrillic-safe, unicode-property splitter.
 * Drops tokens shorter than 2 characters (dropping the "г" mass unit noise
 * would collide with brand initials — keep length ≥ 2).
 */
export function tokenize(value: string | null | undefined): Set<string> {
  const normalized = normalizeForSearch(value);
  if (!normalized) {
    return new Set();
  }
  return new Set(
    normalized
      .split(/[^\p{L}\p{N}]+/u)
      .filter((token) => token.length >= 2),
  );
}

function jaccard(left: Set<string>, right: Set<string>): number {
  if (left.size === 0 && right.size === 0) {
    return 0;
  }
  let intersection = 0;
  for (const token of left) {
    if (right.has(token)) {
      intersection += 1;
    }
  }
  const union = left.size + right.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Package match: 1.0 when both sides normalize to the same numeric+unit
 * (e.g., "200 г" ~ "200г" ~ "0,2 кг" — kg/g are normalized to grams),
 * 0.5 when both have a package but disagree, 0 when one side is empty.
 */
function matchPackage(left: string | null | undefined, right: string | null | undefined): number {
  const l = extractGrams(left);
  const r = extractGrams(right);
  if (l === null && r === null) {
    return 0;
  }
  if (l === null || r === null) {
    return 0;
  }
  const diff = Math.abs(l - r);
  const relative = diff / Math.max(l, r);
  if (relative < 0.05) {
    return 1;
  }
  return 0.5;
}

function extractGrams(value: string | null | undefined): number | null {
  if (!value) {
    return null;
  }
  const match = value.match(/(\d+(?:[.,]\d+)?)\s?(кг|г|л|мл|шт)/i);
  if (!match) {
    return null;
  }
  const magnitude = Number.parseFloat(match[1].replace(",", "."));
  if (!Number.isFinite(magnitude)) {
    return null;
  }
  const unit = match[2].toLowerCase();
  if (unit === "кг" || unit === "л") {
    return magnitude * 1000;
  }
  return magnitude;
}

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
