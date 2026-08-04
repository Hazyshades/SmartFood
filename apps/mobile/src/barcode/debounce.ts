export const DEFAULT_BARCODE_DEBOUNCE_MS = 1500;

export interface BarcodeDebouncer {
  /**
   * Returns `true` when the caller SHOULD proceed with a lookup for `barcode`.
   * Returns `false` when the same code was accepted within `windowMs`.
   */
  accept(barcode: string): boolean;
  reset(): void;
}

/**
 * Pure debounce filter used by both camera and manual input. Deliberately
 * synchronous so React handlers can call `.accept()` before doing any state
 * transitions.
 */
export function createBarcodeDebouncer(options: { windowMs?: number; now?: () => number } = {}): BarcodeDebouncer {
  const windowMs = options.windowMs ?? DEFAULT_BARCODE_DEBOUNCE_MS;
  const now = options.now ?? Date.now;
  let lastBarcode: string | null = null;
  let lastAcceptedAt = 0;

  return {
    accept(barcode) {
      const timestamp = now();
      if (lastBarcode === barcode && timestamp - lastAcceptedAt < windowMs) {
        return false;
      }
      lastBarcode = barcode;
      lastAcceptedAt = timestamp;
      return true;
    },
    reset() {
      lastBarcode = null;
      lastAcceptedAt = 0;
    },
  };
}
