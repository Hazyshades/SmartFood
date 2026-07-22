import type { FreshnessState, ProductOfferDto, ProductSort } from "@smartfood/shared";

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

export const freshnessText: Record<FreshnessState, string> = {
  fresh: "свежие данные",
  stale: "данные устарели",
  unknown: "свежесть неизвестна",
};

export function formatObservedAt(observedAt: string | null | undefined): string {
  if (!observedAt) return "время наблюдения неизвестно";
  const date = new Date(observedAt);
  if (Number.isNaN(date.getTime())) return "время наблюдения неизвестно";
  return date.toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatOfferFreshness(offer: ProductOfferDto | null | undefined): string {
  if (!offer) return freshnessText.unknown;
  return `${freshnessText[offer.freshness]} · ${formatObservedAt(offer.observedAt)}`;
}
