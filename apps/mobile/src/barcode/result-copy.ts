import type { BarcodeLookupDto, ConfidenceState } from "@smartfood/shared";

export interface ResultCopy {
  title: string;
  provenance: string;
  provenanceTone: "local" | "external" | "none";
  confidenceLabel: string;
  freshnessLabel: string | null;
  hint: string | null;
}

/**
 * Renders a source-aware label set for the result screen. Kept pure so the
 * view can stay a dumb renderer and tests do not need to mount RN components.
 */
export function resolveResultCopy(dto: BarcodeLookupDto): ResultCopy {
  if (dto.match === "local" && dto.product) {
    return {
      title: dto.product.name,
      provenance: "Из нашего каталога",
      provenanceTone: "local",
      confidenceLabel: confidenceLabel(dto.confidence),
      freshnessLabel: freshnessLabel(dto.freshness),
      hint: null,
    };
  }
  if (dto.match === "external" && dto.externalProduct) {
    return {
      title: dto.externalProduct.name,
      provenance: "Из Open Food Facts",
      provenanceTone: "external",
      confidenceLabel: confidenceLabel(dto.confidence),
      freshnessLabel: null,
      hint: "Локальных цен нет — данные из открытой базы, проверьте состав.",
    };
  }
  return {
    title: dto.reason === "invalid-barcode" ? "Штрихкод не распознан" : "Не найдено",
    provenance: dto.reason === "conflict" ? "Неоднозначное совпадение" : "Ничего не нашли",
    provenanceTone: "none",
    confidenceLabel: dto.reason === "conflict" ? "Требует ручной разметки" : "Данных нет",
    freshnessLabel: null,
    hint: dto.reason === "invalid-barcode"
      ? "Введите EAN-8, UPC-12, EAN-13 или ITF-14."
      : "Попробуйте отсканировать ещё раз или введите штрихкод вручную.",
  };
}

function confidenceLabel(state: ConfidenceState): string {
  if (state === "confirmed") return "Подтверждено";
  if (state === "likely") return "Скорее всего верно";
  if (state === "conflict") return "Конфликт данных";
  return "Не подтверждено";
}

function freshnessLabel(state: BarcodeLookupDto["freshness"]): string | null {
  if (state === "fresh") return "Свежая цена";
  if (state === "stale") return "Цена может быть устаревшей";
  return null;
}
