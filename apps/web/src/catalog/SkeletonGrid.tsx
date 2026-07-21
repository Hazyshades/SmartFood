export function SkeletonGrid() {
  return (
    <div className="product-grid" aria-hidden="true">
      {Array.from({ length: 8 }).map((_, index) => (
        <article key={index} className="product-card skeleton-card">
          <div className="skeleton image" />
          <div className="product-main">
            <div className="skeleton line wide" />
            <div className="skeleton line short" />
            <div className="skeleton chips" />
            <div className="skeleton line medium" />
          </div>
        </article>
      ))}
    </div>
  );
}
