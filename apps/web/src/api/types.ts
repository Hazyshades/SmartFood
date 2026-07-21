import type { FilterPresetDto, IngredientFlagKey } from "@smartfood/shared";

export type FiltersResponse = {
  flags: Array<{ key: IngredientFlagKey; label: string }>;
  presets: FilterPresetDto[];
};
