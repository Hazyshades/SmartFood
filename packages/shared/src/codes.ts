export const ingredientFlagKeys = [
  "contains_palm_oil",
  "contains_added_sugar",
  "contains_sweetener",
  "contains_gluten",
] as const;
export type IngredientFlagKey = (typeof ingredientFlagKeys)[number];

export const retailerCodes = ["kuper", "metro", "pyaterochka", "magnit", "vkusvill", "dixy"] as const;
export type RetailerCode = (typeof retailerCodes)[number];

export const productSortValues = ["relevance", "protein_desc", "price_asc", "name_asc"] as const;
export type ProductSort = (typeof productSortValues)[number];
