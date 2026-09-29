import { X } from "lucide-react";
import { resolveOfferFreshness, DEFAULT_OFFER_FRESHNESS_MAX_AGE_HOURS } from "@smartfood/shared";
import type { ComparisonProduct, ComparisonRow } from "@smartfood/shared";
import {
  Macro,
  confidenceText,
  formatPrice,
  formatProductMeta,
  formatProductName,
  formatProductsInComparison,
  freshnessText,
  useDialog,
} from "../shared-ui/index.js";
import { useAnalytics } from "../analytics/index.js";
import { buildComparisonRows } from "./comparison-rows.js";
import { formatPricePerUnit } from "./format-price-per-unit.js";

function formatConfidence(state: string): string {
  if (state === "confirmed" || state === "likely" || state === "unknown" || state === "conflict") {
    return confidenceText[state];
  }
  return state;
}

function FlagList({ label, flags }: { label: string; flags: string[] }) {
  return (
    <div className="comparison-flags-group">
      <strong>{label}</strong>
      {flags.length > 0 ? <ul>{flags.map((flag) => <li key={flag}>{flag}</li>)}</ul> : <span>нет данных</span>}
    </div>
  );
}

function MacroCells({ row }: { row: ComparisonRow }) {
  return (
    <div className="macro-row comparison-macros">
      {row.proteinPer100g === null ? <span className="macro-empty">Б нет данных</span> : <Macro label="Б" value={row.proteinPer100g} />}
      {row.fatPer100g === null ? <span className="macro-empty">Ж нет данных</span> : <Macro label="Ж" value={row.fatPer100g} />}
      {row.carbsPer100g === null ? <span className="macro-empty">У нет данных</span> : <Macro label="У" value={row.carbsPer100g} />}
      {row.kcalPer100g === null ? <span className="macro-empty">ккал нет данных</span> : <Macro label="ккал" value={row.kcalPer100g} />}
    </div>
  );
}

export function ComparisonDrawer({
  products,
  onClose,
  onOpenProduct,
}: {
  products: ComparisonProduct[];
  onClose: () => void;
  onOpenProduct: (productId: string) => void;
}) {
  const { track } = useAnalytics();
  const { panelRef, state, requestClose } = useDialog<HTMLElement>(onClose);
  const rows = buildComparisonRows(products);

  return (
    <div
      className="drawer-backdrop comparison-backdrop"
      data-state={state}
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <aside
        className="comparison-drawer"
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Сравнение товаров"
      >
        <div className="comparison-header">
          <div>
            <h2>Сравнение товаров</h2>
            <p>{formatProductsInComparison(rows.length)}</p>
          </div>
          <button className="icon-button" type="button" onClick={requestClose} aria-label="Закрыть сравнение">
            <X size={20} />
          </button>
        </div>

        <div className="comparison-table-scroll">
          <table className="comparison-table">
            <caption className="sr-only">
              Сравнение цены, состава, БЖУ и достоверности выбранных товаров
            </caption>
            <thead>
              <tr>
                <th scope="col">Параметр</th>
                {rows.map((row) => {
                  const displayName = formatProductName(row.name, row.packageText);
                  const meta = formatProductMeta(displayName, row.brand, row.packageText);
                  return (
                    <th key={row.id} scope="col">
                      <button className="comparison-product-button" type="button" onClick={() => onOpenProduct(row.id)}>
                        {displayName}
                      </button>
                      {meta ? <span>{meta}</span> : null}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Ритейлер и цена</th>
                {rows.map((row) => {
                  const offer = row.bestOffer;
                  const freshness = resolveOfferFreshness(offer?.observedAt, {
                    maxAgeHours: DEFAULT_OFFER_FRESHNESS_MAX_AGE_HOURS,
                  });
                  return (
                    <td key={row.id}>
                      <strong>{offer?.retailerName ?? "Сеть неизвестна"}</strong>
                      <p className="tabular">{formatPrice(offer)}</p>
                      <span className={`freshness-note ${freshness}`} title={offer?.observedAt}>
                        {freshnessText[freshness]}
                      </span>
                      {offer?.sourceUrl ? (
                        <a
                          className="comparison-store-link"
                          href={offer.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={() => track("store_link_clicked", { retailerCode: offer.retailerCode })}
                        >
                          Открыть у продавца
                        </a>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
              <tr>
                <th scope="row">Цена за единицу</th>
                {rows.map((row) => (
                  <td key={row.id}>
                    <strong className="tabular">{formatPricePerUnit(row.pricePerUnit)}</strong>
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">БЖУ и ккал</th>
                {rows.map((row) => <td key={row.id}><MacroCells row={row} /></td>)}
              </tr>
              <tr>
                <th scope="row">Флаги</th>
                {rows.map((row) => (
                  <td key={row.id} className="comparison-flags">
                    <FlagList label="Есть" flags={row.flagsPresent} />
                    <FlagList label="Нет" flags={row.flagsAbsent} />
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">Достоверность</th>
                {rows.map((row) => (
                  <td key={row.id}>
                    <span className={`confidence ${row.confidenceState}`}>{formatConfidence(row.confidenceState)}</span>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </aside>
    </div>
  );
}
