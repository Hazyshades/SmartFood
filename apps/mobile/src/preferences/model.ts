import { z } from "zod";
import { ingredientFlagKeys, retailerCodes, type IngredientFlagKey, type RetailerCode } from "@smartfood/shared";

export const preferencesSchema = z.object({
  version: z.literal(1),
  retailerCodes: z.array(z.enum(retailerCodes)),
  excludeFlags: z.array(z.enum(ingredientFlagKeys)),
  maxPricePerUnit: z.number().nonnegative().optional(),
  updatedAt: z.string(),
});

export type Preferences = z.infer<typeof preferencesSchema>;

export const PREFERENCES_KEY = "preferences";

export function createDefaultPreferences(now: string): Preferences {
  return {
    version: 1,
    retailerCodes: [],
    excludeFlags: [],
    maxPricePerUnit: undefined,
    updatedAt: now,
  };
}

export interface PreferencesUpdatePayload {
  retailerCodes: RetailerCode[];
  excludeFlags: IngredientFlagKey[];
  maxPricePerUnit?: number;
}

export function analyticsPropsFor(prefs: PreferencesUpdatePayload): {
  retailerCount: number;
  excludeFlagCount: number;
  hasMaxPrice: boolean;
} {
  return {
    retailerCount: prefs.retailerCodes.length,
    excludeFlagCount: prefs.excludeFlags.length,
    hasMaxPrice: prefs.maxPricePerUnit !== undefined,
  };
}
