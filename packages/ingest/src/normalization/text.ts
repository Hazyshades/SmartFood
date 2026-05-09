import { createHash } from "node:crypto";

export function normalizeWhitespace(value: string | null | undefined): string {
  return String(value ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeForSearch(value: string | null | undefined): string {
  return normalizeWhitespace(value)
    .toLowerCase()
    .replace(/ё/g, "е");
}

export function parseDecimal(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const normalized = String(value)
    .replace(/\u00a0/g, " ")
    .replace(",", ".")
    .replace(/[^\d.-]/g, "")
    .trim();
  if (!normalized) {
    return null;
  }
  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function stableHash(value: string): string {
  return createHash("sha1").update(value).digest("hex").slice(0, 16);
}

export function makeCanonicalKey(parts: Array<string | null | undefined>): string {
  const normalized = parts.map(normalizeForSearch).filter(Boolean).join("|");
  return normalized ? `name:${stableHash(normalized)}` : `unknown:${stableHash(JSON.stringify(parts))}`;
}

export function extractPackageText(name: string, fallback?: string | null): string | null {
  const candidates = [fallback, name].map(normalizeWhitespace).filter(Boolean);
  for (const candidate of candidates) {
    const match = candidate.match(/(\d+(?:[.,]\d+)?)\s?(кг|г|л|мл|шт)\b/i);
    if (match) {
      return `${match[1].replace(".", ",")} ${match[2].toLowerCase()}`;
    }
  }
  return null;
}

export function extractBrandFromCollections(collectionsLine: string | null | undefined): string | null {
  const text = normalizeWhitespace(collectionsLine);
  if (!text) {
    return null;
  }
  const match = text.match(/Бренд:\s*([^:]+?)(?:Вид|Тип|Вес|Жирность|Калорийность|$)/i);
  return match ? normalizeWhitespace(match[1]) : null;
}

export function extractPriceRub(value: string | null | undefined): number | null {
  const text = normalizeWhitespace(value);
  const match = text.match(/(\d+(?:[\s\u00a0]\d{3})*(?:[,.]\d{1,2})?)\s?₽/);
  return match ? parseDecimal(match[1]) : null;
}
