import type { ProductSort } from "@smartfood/shared";

export function sortLabel(sort: ProductSort): string {
  return {
    relevance: "Релев.",
    protein_desc: "Белок",
    price_asc: "Цена",
    name_asc: "А-Я",
  }[sort];
}
