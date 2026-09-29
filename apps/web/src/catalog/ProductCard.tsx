import { Check, Plus } from "lucide-react";
import { COMPARISON_MAX_ITEMS, DEFAULT_OFFER_FRESHNESS_MAX_AGE_HOURS, computePricePerUnit, resolveOfferFreshness } from "@smartfood/shared";
import type { ProductCardDto } from "@smartfood/shared";
import { formatPricePerUnit, useComparisonSelection } from "../comparison/index.js";
import {
  NutritionSummary,
  ProductImage,
  buildProductBadges,
  formatObservedAt,
  formatPrice,
  formatProductMeta,
  formatProductName,
  freshnessText,
  summarizeConfidence,
} from "../shared-ui/index.js";

export function ProductCard({ product, onOpen }: { product: ProductCardDto; onOpen: () => void }) {
  const { selection, toggle, isSelected } = useComparisonSelection();
  const badges = buildProductBadges(product);
  const confidence = summarizeConfidence(product.flags, product.nutrition);
  const selected = isSelected(product.id);
  const selectionFull = selection.length >= COMPARISON_MAX_ITEMS && !selected;
  const freshness = resolveOfferFreshness(product.bestOffer?.observedAt, {
    maxAgeHours: DEFAULT_OFFER_FRESHNESS_MAX_AGE_HOURS,
  });
  const displayName = formatProductName(product.name, product.packageText);
  const meta = formatProductMeta(displayName, product.brand, product.packageText);
  const pricePerUnit = computePricePerUnit(product.bestOffer?.priceValue, product.packageText);

  return (
    <article className="product-card" data-testid="product-card">
      <div
        className="product-card-trigger"
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onOpen();
          }
        }}
        aria-haspopup="dialog"
        aria-label={`Открыть карточку: ${displayName}`}
      >
        <div className="product-head">
          <div className="product-image">
            <ProductImage src={product.imageUrl} alt="" />
          </div>
          <div className="product-heading">
            <h3>{displayName}</h3>
            {meta ? <p>{meta}</p> : null}
          </div>
        </div>
        <div className="price-block">
          <strong className={`price-value${product.bestOffer?.priceValue ? "" : " is-unknown"}`}>{formatPrice(product.bestOffer)}</strong>
          <span className="price-source">
            <span className="price-retailer">{product.bestOffer?.retailerName ?? "Сеть неизвестна"}</span>
            {pricePerUnit ? <span className="price-unit">{formatPricePerUnit(pricePerUnit)}</span> : null}
          </span>
        </div>

        <NutritionSummary nutrition={product.nutrition} />

        <div className="product-foot">
          <span className={`freshness-note ${freshness}`} title={formatObservedAt(product.bestOffer?.observedAt)}>
            {freshnessText[freshness]}
          </span>
          <span className={`confidence-note ${confidence.state}`}>
            <span className="confidence-dot" aria-hidden="true" />
            <span>{confidence.label}</span>
          </span>
        </div>

        {badges.length ? (
          <div className="badge-row">
            {badges.map((badge) => (
              <span key={badge.label} className={`product-badge ${badge.tone}`} title={badge.title}>
                {badge.label}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      <button
        className={`compare-checkbox ${selected ? "selected" : ""}`}
        type="button"
        aria-pressed={selected}
        aria-label={`Сравнить ${displayName}`}
        disabled={selectionFull}
        title={selectionFull ? "Максимум 3 товара" : selected ? "Убрать из сравнения" : "Добавить к сравнению"}
        onClick={(event) => {
          event.stopPropagation();
          if (!selectionFull) toggle(product.id);
        }}
      >
        {selected ? <Check size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
      </button>
    </article>
  );
}
