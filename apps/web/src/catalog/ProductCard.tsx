import { AlertCircle, ChevronRight, CircleHelp, ShieldCheck, ShoppingBag } from "lucide-react";
import type { ProductCardDto } from "@smartfood/shared";
import { NutritionSummary, buildProductBadges, formatPrice, summarizeConfidence } from "../shared-ui/index.js";

export function ProductCard({ product, onOpen }: { product: ProductCardDto; onOpen: () => void }) {
  const badges = buildProductBadges(product);
  const confidence = summarizeConfidence(product.flags, product.nutrition);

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
          <ChevronRight className="card-arrow" size={18} />
        </div>

        <div className="offer-row">
          <span className="retailer-pill">
            <ShoppingBag size={14} />
            {product.bestOffer?.retailerName ?? "Сеть неизвестна"}
          </span>
          <strong>{formatPrice(product.bestOffer)}</strong>
        </div>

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
