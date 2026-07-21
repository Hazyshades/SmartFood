import type { ProductOfferDto, ProductSort } from "@smartfood/shared";

export function sortLabel(value: ProductSort): string {
  return {
    relevance: "Релевантность",
    protein_desc: "Белок",
    price_asc: "Цена",
    name_asc: "А-Я",
  }[value];
}

export function formatPrice(offer: ProductOfferDto | null | undefined): string {
  if (!offer?.priceValue) return "Цена неизвестна";
  return `${offer.priceValue.toFixed(2)} ₽`;
}
