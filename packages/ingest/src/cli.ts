import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createDefaultAdapters, loadNormalizedProducts } from "./index.js";

const command = process.argv[2];
const __dirname = dirname(fileURLToPath(import.meta.url));
const defaultDataRoot = resolve(__dirname, "..", "..", "..");
const dataRoot = resolve(process.env.SMARTFOOD_DATA_ROOT ?? defaultDataRoot);

if (command !== "korotko") {
  console.error("Usage: npm run inspect:korotko -- [korotko]");
  process.exit(1);
}

const products = await loadNormalizedProducts(createDefaultAdapters(dataRoot), {
  cityId: "moscow",
  cityName: "Москва",
  referenceStoreCode: "metro-default",
  referenceStoreName: "METRO reference store",
});

const korotkoProducts = products.filter((x) => x.source === "korotko");
const withIngredients = korotkoProducts.filter((x) => x.ingredientsText).length;
const withFullNutrition = korotkoProducts.filter(
  (x) =>
    x.nutrition.proteinPer100g !== null &&
    x.nutrition.fatPer100g !== null &&
    x.nutrition.carbsPer100g !== null &&
    x.nutrition.kcalPer100g !== null,
).length;
const withConfirmedNutrition = korotkoProducts.filter((x) => x.nutrition.confidence === "confirmed").length;
const palmOil = korotkoProducts.filter((x) => x.flags.some((f) => f.key === "contains_palm_oil" && f.value === true)).length;

console.log(
  JSON.stringify(
    {
      productsTotal: products.length,
      korotko: { products: korotkoProducts.length, withIngredients, withFullNutrition, withConfirmedNutrition, palmOil },
    },
    null,
    2,
  ),
);
