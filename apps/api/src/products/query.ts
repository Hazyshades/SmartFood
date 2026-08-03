import { filterPresets, filterQuerySchema, type FilterQuery, type IngredientFlagKey, type RetailerCode } from "@smartfood/shared";

/**
 * Result of `parseProductsQuery`: FilterQuery plus the derived `maxCarbsPer100g`
 * that some presets inject. Exposed as a named type so consumers do not depend
 * on `ReturnType<typeof parseProductsQuery>`.
 */
export interface ParsedProductsQuery extends FilterQuery {
  maxCarbsPer100g?: number;
}

export function parseProductsQuery(raw: Record<string, unknown>): ParsedProductsQuery {
  const parsed = filterQuerySchema.parse({
    cityId: asSingle(raw.cityId) ?? "moscow",
    retailers: asArray(raw.retailers) as RetailerCode[],
    q: asSingle(raw.q),
    excludeFlags: asArray(raw.excludeFlags) as IngredientFlagKey[],
    includeFlags: asArray(raw.includeFlags) as IngredientFlagKey[],
    minProteinPer100g: asNumber(raw.minProteinPer100g),
    dietPreset: asSingle(raw.dietPreset),
    sort: asSingle(raw.sort) ?? "relevance",
    page: asNumber(raw.page) ?? 1,
    pageSize: asNumber(raw.pageSize) ?? 30,
  });

  const preset = parsed.dietPreset ? filterPresets.find((x) => x.slug === parsed.dietPreset) : null;
  return {
    ...parsed,
    excludeFlags: unique([...(preset?.excludeFlags ?? []), ...parsed.excludeFlags]),
    includeFlags: unique([...(preset?.includeFlags ?? []), ...parsed.includeFlags]),
    minProteinPer100g: parsed.minProteinPer100g ?? preset?.minProteinPer100g ?? undefined,
    maxCarbsPer100g: preset?.maxCarbsPer100g ?? undefined,
  };
}

function asArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap(asArray);
  }
  if (typeof value === "string") {
    return value
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
  }
  return [];
}

function asSingle(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    return asSingle(value[0]);
  }
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function asNumber(value: unknown): number | undefined {
  const raw = asSingle(value);
  if (!raw) {
    return undefined;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}
