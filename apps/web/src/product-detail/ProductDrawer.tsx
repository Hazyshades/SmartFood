import { Info, X } from "lucide-react";
import type { ProductDetailDto } from "@smartfood/shared";
import { NutritionSummary, ProductImage, confidenceText, formatOfferFreshness, formatPrice, formatProductMeta, formatProductName, useDialog } from "../shared-ui/index.js";
import { useAnalytics } from "../analytics/index.js";

export function ProductDrawer({ product, onClose }: { product: ProductDetailDto; onClose: () => void }) {
  const { track } = useAnalytics();
  const { panelRef, state, requestClose } = useDialog<HTMLElement>(onClose);
  const displayName = formatProductName(product.name, product.packageText);
  const meta = formatProductMeta(displayName, product.brand, product.packageText);

  return (
    <div
      className="drawer-backdrop"
      data-state={state}
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <aside
        className="drawer"
        ref={panelRef}
        data-testid="product-detail"
        role="dialog"
        aria-label={displayName}
      >
        <div className="drawer-header">
          <div>
            <h2>{displayName}</h2>
            {meta ? <p>{meta}</p> : null}
          </div>
          <button className="icon-button" type="button" onClick={requestClose} aria-label="Закрыть">
            <X size={20} />
          </button>
        </div>

        <div className="drawer-hero">
          <div className="drawer-image">
            <ProductImage src={product.imageUrl} alt="" />
          </div>
          <div className="drawer-offer-card">
            <span className="eyebrow">Цена предложения</span>
            <strong>{formatPrice(product.bestOffer)}</strong>
            <p>{product.bestOffer?.retailerName ?? "Сеть неизвестна"}</p>
            <p className={`freshness ${product.bestOffer?.freshness ?? "unknown"}`}>
              {formatOfferFreshness(product.bestOffer)}
            </p>
          </div>
        </div>

        <section className="drawer-section">
          <h3>Нутриенты на 100 г</h3>
          <NutritionSummary nutrition={product.nutrition} large />
        </section>

        <section className="drawer-section">
          <h3>Состав</h3>
          <p>{product.ingredientsText?.replace(/\s*\u2014\s*/gu, ": ") ?? "Состав неизвестен"}</p>
        </section>

        <section className="drawer-section">
          <h3>Проверки</h3>
          <div className="reason-list">
            {product.flags.map((flag) => (
              <div key={flag.key} className={`reason-row ${flag.confidence}`}>
                <Info size={16} />
                <div>
                  <strong>{flag.label}</strong>
                  <p>{flag.reason}</p>
                </div>
                <span className={`confidence ${flag.confidence}`}>
                  {flag.value === true ? "есть" : flag.value === false ? "нет" : "нет данных"} ·{" "}
                  {confidenceText[flag.confidence]}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="drawer-section">
          <h3>Предложения</h3>
          <div className="offer-list">
            {product.offers.map((offer) => (
              <div key={`${offer.retailerCode}-${offer.observedAt}-${offer.priceValue}`} className="offer-card">
                <span>{offer.retailerName}</span>
                <strong>{formatPrice(offer)}</strong>
                <p>{offer.availability}</p>
                <p className={`freshness ${offer.freshness}`}>{formatOfferFreshness(offer)}</p>
                {offer.sourceUrl ? (
                  <a
                    href={offer.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => track("store_link_clicked", { retailerCode: offer.retailerCode })}
                  >
                    Открыть у продавца
                  </a>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      </aside>
    </div>
  );
}
