import type { ConfidenceState, IngredientFlagDto, NutritionDto } from "@smartfood/shared";

export const confidenceText: Record<ConfidenceState, string> = {
  confirmed: "подтверждено",
  likely: "вероятно",
  unknown: "нет данных",
  conflict: "конфликт",
};

export const confidenceShortText: Record<ConfidenceState, string> = {
  confirmed: "Данные подтверждены",
  likely: "Данные вероятные",
  unknown: "Данных не хватает",
  conflict: "Есть конфликт",
};

export function summarizeConfidence(
  flags: IngredientFlagDto[],
  nutrition: NutritionDto | null | undefined,
): { state: ConfidenceState; label: string } {
  if (flags.some((flag) => flag.confidence === "conflict") || nutrition?.confidence === "conflict") {
    return { state: "conflict", label: confidenceShortText.conflict };
  }
  if (flags.every((flag) => flag.confidence === "unknown") && (!nutrition || nutrition.confidence === "unknown")) {
    return { state: "unknown", label: confidenceShortText.unknown };
  }
  if (flags.some((flag) => flag.confidence === "likely") || nutrition?.confidence === "likely") {
    return { state: "likely", label: confidenceShortText.likely };
  }
  return { state: "confirmed", label: confidenceShortText.confirmed };
}
