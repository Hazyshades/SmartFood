import type { AnalyticsClient, BarcodeLookupDto } from "@smartfood/shared";
import { normalizeBarcode } from "@smartfood/shared";
import type { MobileCatalogueApi } from "../api/index.js";
import { createBarcodeDebouncer, type BarcodeDebouncer } from "./debounce.js";

export type BarcodeScanSource = "camera" | "manual";
export type BarcodeDeniedReason = "permission" | "unavailable";

export type ScannerStatus =
  | { kind: "idle" }
  | { kind: "loading"; barcode: string; source: BarcodeScanSource }
  | { kind: "result"; barcode: string; source: BarcodeScanSource; dto: BarcodeLookupDto }
  | { kind: "error"; barcode: string; source: BarcodeScanSource; message: string };

export interface ScannerController {
  submit(rawBarcode: string, source: BarcodeScanSource): Promise<void>;
  markDenied(reason: BarcodeDeniedReason): void;
  reset(): void;
  getStatus(): ScannerStatus;
}

export interface ScannerControllerOptions {
  api: Pick<MobileCatalogueApi, "barcodeLookup">;
  analytics: AnalyticsClient;
  cityId?: string;
  onStatusChange(status: ScannerStatus): void;
  debouncer?: BarcodeDebouncer;
}

/**
 * Framework-independent controller powering both `BarcodeScannerScreen` and
 * its unit tests. Owns the debounce, permission-denied de-dup, and the
 * single-shot analytics contract so RN components stay dumb.
 */
export function createScannerController(options: ScannerControllerOptions): ScannerController {
  const debouncer = options.debouncer ?? createBarcodeDebouncer();
  const cityId = options.cityId ?? "moscow";
  let status: ScannerStatus = { kind: "idle" };
  let deniedEmitted = false;

  function setStatus(next: ScannerStatus): void {
    status = next;
    options.onStatusChange(next);
  }

  async function submit(rawBarcode: string, source: BarcodeScanSource): Promise<void> {
    const normalized = normalizeBarcode(rawBarcode) ?? rawBarcode.trim();
    if (source === "camera" && !debouncer.accept(normalized)) {
      return;
    }
    options.analytics.track("barcode_scan_started", { source });
    setStatus({ kind: "loading", barcode: normalized, source });
    try {
      const dto = await options.api.barcodeLookup(normalized, cityId);
      options.analytics.track("barcode_lookup_completed", {
        match: dto.match,
        confidence: dto.confidence,
        source,
      });
      setStatus({ kind: "result", barcode: normalized, source, dto });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Не удалось получить ответ";
      setStatus({ kind: "error", barcode: normalized, source, message });
    }
  }

  return {
    submit,
    markDenied(reason) {
      if (deniedEmitted) {
        return;
      }
      deniedEmitted = true;
      options.analytics.track("barcode_scan_denied", { reason });
    },
    reset() {
      debouncer.reset();
      setStatus({ kind: "idle" });
    },
    getStatus() {
      return status;
    },
  };
}
