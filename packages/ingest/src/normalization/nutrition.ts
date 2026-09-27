import {
  NUTRITION_CONFLICT_EPSILON,
  hasAnyMacro,
  hasCompleteMacroSet,
  resolveStructuredNutritionConfidence,
  type ConfidenceState,
} from "@smartfood/shared";
import type { NormalizedNutritionInput } from "../types.js";
import { normalizeForSearch, parseDecimal } from "./text.js";

/** Per-100g macros cannot exceed 100 g; energy is capped well above any real product. */
const MACRO_MAX = 100;
const KCAL_MAX = 1200;
const emptyNutrition = (source: string): NormalizedNutritionInput => ({
  proteinPer100g: null,
  fatPer100g: null,
  carbsPer100g: null,
  kcalPer100g: null,
  confidence: "unknown",
  source,
});

export function nutritionFrom5kaNutrients(nutrients: unknown, source = "5ka.nutrients"): NormalizedNutritionInput {
  const result = emptyNutrition(source);
  if (!Array.isArray(nutrients)) {
    return result;
  }

  for (const item of nutrients) {
    if (typeof item !== "object" || item === null) {
      continue;
    }
    const text = "text" in item ? normalizeForSearch(String(item.text ?? "")) : "";
    const raw = "value" in item ? item.value : null;
    if (text.includes("бел")) {
      result.proteinPer100g = readBoundedValue(raw, MACRO_MAX);
    } else if (text.includes("жир")) {
      result.fatPer100g = readBoundedValue(raw, MACRO_MAX);
    } else if (text.includes("углев")) {
      result.carbsPer100g = readBoundedValue(raw, MACRO_MAX);
    } else if (text.includes("ккал")) {
      result.kcalPer100g = readBoundedValue(raw, KCAL_MAX);
    }
  }

  result.confidence = resolveStructuredNutritionConfidence(result);
  return result;
}

export function nutritionFromRussianText(text: string | null | undefined, source = "text"): NormalizedNutritionInput {
  const normalized = normalizeForSearch(text);
  const result = emptyNutrition(source);
  if (!normalized) {
    return result;
  }

  result.proteinPer100g = readMacro(normalized, ["белки", "белка", "protein"]);
  result.fatPer100g = readMacro(normalized, ["жиры", "жиров", "fat"]);
  result.carbsPer100g = readMacro(normalized, ["углеводы", "углеводов", "carbs", "carbohydrates"]);
  result.kcalPer100g = readKcal(normalized);
  // Text extraction is never confirmed, even with a complete macro set.
  result.confidence = hasAnyMacro(result) ? "likely" : "unknown";
  return result;
}

export function mergeNutrition(primary: NormalizedNutritionInput, fallback: NormalizedNutritionInput): NormalizedNutritionInput {
  if (hasMacroConflict(primary, fallback)) {
    return {
      proteinPer100g: primary.proteinPer100g ?? fallback.proteinPer100g,
      fatPer100g: primary.fatPer100g ?? fallback.fatPer100g,
      carbsPer100g: primary.carbsPer100g ?? fallback.carbsPer100g,
      kcalPer100g: primary.kcalPer100g ?? fallback.kcalPer100g,
      confidence: "conflict",
      source: primary.confidence !== "unknown" ? primary.source : fallback.source,
    };
  }

  const merged = {
    proteinPer100g: primary.proteinPer100g ?? fallback.proteinPer100g,
    fatPer100g: primary.fatPer100g ?? fallback.fatPer100g,
    carbsPer100g: primary.carbsPer100g ?? fallback.carbsPer100g,
    kcalPer100g: primary.kcalPer100g ?? fallback.kcalPer100g,
  };

  let confidence: ConfidenceState = "unknown";
  if (primary.confidence === "conflict" || fallback.confidence === "conflict") {
    confidence = "conflict";
  } else if (!hasAnyMacro(merged)) {
    confidence = "unknown";
  } else if (
    hasCompleteMacroSet(merged) &&
    (primary.confidence === "confirmed" || fallback.confidence === "confirmed")
  ) {
    confidence = "confirmed";
  } else {
    confidence = "likely";
  }

  return {
    ...merged,
    confidence,
    source: primary.confidence !== "unknown" ? primary.source : fallback.source,
  };
}

function hasMacroConflict(primary: NormalizedNutritionInput, fallback: NormalizedNutritionInput): boolean {
  const pairs: Array<[number | null, number | null]> = [
    [primary.proteinPer100g, fallback.proteinPer100g],
    [primary.fatPer100g, fallback.fatPer100g],
    [primary.carbsPer100g, fallback.carbsPer100g],
    [primary.kcalPer100g, fallback.kcalPer100g],
  ];
  return pairs.some(([left, right]) => {
    if (left == null || right == null) {
      return false;
    }
    return Math.abs(left - right) > NUTRITION_CONFLICT_EPSILON;
  });
}

function readMacro(text: string, labels: string[]): number | null {
  for (const label of labels) {
    const word = asWord(label);
    // The separator class must not swallow a leading minus, or "-50" parses as 50.
    const labelThenValue = new RegExp(`${word}[^\\p{L}\\d-]{0,12}(-?\\d+(?:[,.]\\d+)?)\\s*(?:г|g)(?!\\p{L})`, "iu");
    const match = text.match(labelThenValue);
    if (match) {
      return readBoundedNumber(match[1], MACRO_MAX);
    }

    const valueThenLabel = new RegExp(`(-?\\d+(?:[,.]\\d+)?)\\s*(?:г|g)(?!\\p{L})\\s*${word}`, "iu");
    const reverseMatch = text.match(valueThenLabel);
    if (reverseMatch) {
      return readBoundedNumber(reverseMatch[1], MACRO_MAX);
    }
  }
  return null;
}

function readKcal(text: string): number | null {
  const explicitKcal = text.match(/(-?\d+(?:[,.]\d+)?)\s*(?:ккал|kcal)(?!\p{L})/iu);
  if (explicitKcal) {
    return readBoundedNumber(explicitKcal[1], KCAL_MAX);
  }

  const labelKcal = text.match(/(?:калорийность|энергетическая ценность)[^\p{L}\d-]{0,20}(-?\d+(?:[,.]\d+)?)\s*(?:ккал|kcal)?/iu);
  return labelKcal ? readBoundedNumber(labelKcal[1], KCAL_MAX) : null;
}

function readBoundedNumber(value: string, max: number): number | null {
  const parsed = parseDecimal(value);
  return parsed !== null && parsed >= 0 && parsed <= max ? parsed : null;
}

function readBoundedValue(value: unknown, max: number): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  return readBoundedNumber(String(value), max);
}


function asWord(value: string): string {
  return `(?<!\\p{L})${escapeRegex(value)}(?!\\p{L})`;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
