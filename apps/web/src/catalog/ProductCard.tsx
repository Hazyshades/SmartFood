import { AlertCircle, ChevronRight, CircleHelp, ShieldCheck, ShoppingBag } from "lucide-react";
import { COMPARISON_MAX_ITEMS, DEFAULT_OFFER_FRESHNESS_MAX_AGE_HOURS, resolveOfferFreshness } from "@smartfood/shared";
import type { ProductCardDto } from "@smartfood/shared";
import { isComparisonToggleKey, useComparisonSelection } from "../comparison/index.js";
import { NutritionSummary, buildProductBadges, formatObservedAt, formatPrice, freshnessText, summarizeConfidence } from "../shared-ui/index.js";
export function ProductCard({ product, onOpen }: { product: ProductCardDto; onOpen: () => void }) {
  const { selection, toggle, isSelected } = useComparisonSelection();
  const badges = buildProductBadges(product);
  const confidence = summarizeConfidence(product.flags, product.nutrition);
  const selected = isSelected(product.id);
  const selectionFull = selection.length >= COMPARISON_MAX_ITEMS && !selected;
  const freshness = resolveOfferFreshness(product.bestOffer?.observedAt, {
    maxAgeHours: DEFAULT_OFFER_FRESHNESS_MAX_AGE_HOURS,
  });

  return (
    <article
      className="product-card"
      data-testid="product-card"
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen();
        }
      }}
    >
      <div className="product-image">
        {product.imageUrl ? <img src={product.imageUrl} alt="" /> : <span>SF</span>}
      </div>

      <div className="product-main">
        <div className="product-title-row">
          <div>
            <h3>{product.name}</h3>
            <p>{[product.brand, product.packageText].filter(Boolean).join(" · ") || "Карточка продукта"}</p>
          </div>
          <div className="product-card-actions">
            <span
              className={`compare-checkbox ${selected ? "selected" : ""}`}
              role="checkbox"
              aria-checked={selected}
              aria-disabled={selectionFull}
              aria-label={`Сравнить ${product.name}`}
              tabIndex={0}
              title={selectionFull ? "Максимум 3 товара" : "Добавить к сравнению"}
              onClick={(event) => {
                event.stopPropagation();
                if (!selectionFull) toggle(product.id);
              }}
              onKeyDown={(event) => {
                event.stopPropagation();
                if (isComparisonToggleKey(event.key)) {
                  event.preventDefault();
                  if (!selectionFull) toggle(product.id);
                }
              }}
            >
              <span aria-hidden="true">{selected ? "✓" : "+"}</span>
            </span>
            <ChevronRight className="card-arrow" size={18} />
          </div>
        </div>

        <div className="offer-row">
          <span className="retailer-pill">
            <ShoppingBag size={14} />
            {product.bestOffer?.retailerName ?? "Сеть неизвестна"}
          </span>
          <strong>{formatPrice(product.bestOffer)}</strong>
        </div>
        <span className={`freshness-pill ${freshness}`} title={formatObservedAt(product.bestOffer?.observedAt)}>
          {freshnessText[freshness]}
        </span>

        <NutritionSummary nutrition={product.nutrition} />

        <div className="badge-row">
          {badges.length ? badges.map((badge) => <span key={badge.label} className={`product-badge ${badge.tone}`} title={badge.title}>{badge.label}</span>) : null}
        </div>

        <div className={`confidence-note ${confidence.state}`}>
          {confidence.state === "unknown" ? <CircleHelp size={15} /> : confidence.state === "conflict" ? <AlertCircle size={15} /> : <ShieldCheck size={15} />}
          <span>{confidence.label}</span>
        </div>
      </div>
    </article>
  );
}
