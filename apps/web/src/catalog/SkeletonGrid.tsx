export function SkeletonGrid() {
  return (
    <div className="product-grid" aria-busy="true" aria-label="Загрузка каталога">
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
