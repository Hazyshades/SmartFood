import type { ReactNode } from "react";

import type { CityDto, IngredientFlagKey, RetailerCode, RetailerDto } from "@smartfood/shared";
import type { FiltersResponse } from "../api/index.js";

export type ActiveFilter = {
  id: string;
  label: string;
  tone?: "solid" | "soft";
  onRemove?: () => void;
};

export type FilterPanelProps = {
  cities: CityDto[];
  retailers: RetailerDto[];
  filters: FiltersResponse;
  cityId: string;
  selectedRetailers: RetailerCode[];
  selectedPreset: string;
  excludeFlags: IngredientFlagKey[];
  minProtein: number;
  q: string;
  total: number;
  setCityId: (value: string) => void;
  setSelectedRetailers: (value: RetailerCode[]) => void;
  setSelectedPreset: (value: string) => void;
  setExcludeFlags: (value: IngredientFlagKey[]) => void;
  setMinProtein: (value: number) => void;
  setQ: (value: string) => void;
  showBrand?: boolean;
  showSearch?: boolean;
  themeControl?: ReactNode;
};
