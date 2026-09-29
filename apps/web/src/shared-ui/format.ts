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

/**
 * Russian needs three plural forms, and "5 товара" is wrong. Picks the form
 * from the last two digits so 11, 12, 14 and 21-24 do not fall through to the
 * 2-4 rule.
 */
function pluralForm(count: number, one: string, few: string, many: string): string {
  const mod100 = count % 100;
  const mod10 = count % 10;
  if (mod100 >= 11 && mod100 <= 14) return many;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}

export function formatSelectedCount(count: number): string {
  return `${count} ${pluralForm(count, "товар", "товара", "товаров")} ${
    count % 10 === 1 && !(count % 100 >= 11) ? "выбран" : "выбрано"
  }`;
}

export function formatProductsInComparison(count: number): string {
  return `${count} ${pluralForm(count, "товар", "товара", "товаров")} рядом`;
}
