/**
 * Normalizes a raw barcode string into a plain digit string of a supported EAN
 * length, or `null` if the input cannot represent a barcode.
 *
 * Strips whitespace and dashes, verifies the remaining characters are digits,
 * then keeps only EAN-8, UPC-12/EAN-13, and ITF-14 lengths. Callers should
 * treat `null` as "invalid input" and short-circuit any lookup.
 */
export function normalizeBarcode(input: string | null | undefined): string | null {
  if (input === null || input === undefined) {
    return null;
  }
  const stripped = input.replace(/[\s-]/g, "");
  if (stripped.length === 0) {
    return null;
  }
  if (!/^\d+$/.test(stripped)) {
    return null;
  }
  if (stripped.length !== 8 && stripped.length !== 12 && stripped.length !== 13 && stripped.length !== 14) {
    return null;
  }
  return stripped;
}
