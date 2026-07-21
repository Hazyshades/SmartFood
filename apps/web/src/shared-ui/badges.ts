import type { IngredientFlagDto, IngredientFlagKey, ProductCardDto } from "@smartfood/shared";
import type { ProductBadge } from "./types.js";

function flagByKey(flags: IngredientFlagDto[], key: IngredientFlagKey): IngredientFlagDto | undefined {
  return flags.find((flag) => flag.key === key);
}

export function buildProductBadges(product: ProductCardDto): ProductBadge[] {
  const badges: ProductBadge[] = [];
  const protein = product.nutrition?.proteinPer100g;
  if (typeof protein === "number" && protein >= 10) badges.push({ label: `Белок ${Math.round(protein)} г`, tone: "good" });

  const palm = flagByKey(product.flags, "contains_palm_oil");
  if (palm?.value === false && palm.confidence !== "unknown") badges.push({ label: "Без пальмового", tone: "good", title: palm.reason });
  if (palm?.value === true) badges.push({ label: "Пальмовое масло", tone: "bad", title: palm.reason });

  const sugar = flagByKey(product.flags, "contains_added_sugar");
  if (sugar?.value === false && sugar.confidence !== "unknown") badges.push({ label: "Без сахара", tone: "good", title: sugar.reason });
  if (sugar?.value === true) badges.push({ label: "Добавленный сахар", tone: "warn", title: sugar.reason });

  const sweetener = flagByKey(product.flags, "contains_sweetener");
  if (sweetener?.value === true) badges.push({ label: "Подсластители", tone: "warn", title: sweetener.reason });

  if (!badges.length && product.flags.some((flag) => flag.confidence === "unknown")) {
    badges.push({ label: "Состав неизвестен", tone: "neutral" });
  }

  return badges.slice(0, 4);
}
