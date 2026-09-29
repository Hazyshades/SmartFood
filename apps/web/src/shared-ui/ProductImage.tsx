import { useEffect, useState } from "react";

/**
 * Product photo with a monogram fallback.
 *
 * A catalogue image URL is only as reliable as the exporter that wrote it:
 * a placeholder host, a 404, or a site logo scraped as a product shot. Any of
 * those otherwise renders as an empty box, which reads as a broken product
 * rather than missing imagery — so the fallback keys off load failure, not off
 * the URL being absent.
 *
 * Renders bare so the caller's `.product-image img` / `.product-image span`
 * rules apply without an extra wrapper in between.
 */
export function ProductImage({ src, alt }: { src: string | null; alt: string }) {
  const [failed, setFailed] = useState(false);

  // A new src on the same node (re-sort, pagination) must retry.
  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return <span className="image-fallback">SF</span>;
  }

  return <img src={src} alt={alt} loading="lazy" decoding="async" onError={() => setFailed(true)} />;
}
