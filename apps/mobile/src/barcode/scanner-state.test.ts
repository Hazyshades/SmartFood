import { describe, expect, it, vi } from "vitest";
import type { AnalyticsClient, BarcodeLookupDto } from "@smartfood/shared";
import type { MobileCatalogueApi } from "../api/index.js";
import { createBarcodeDebouncer } from "./debounce.js";
import { createScannerController, type ScannerStatus } from "./scanner-state.js";

function makeAnalytics(): AnalyticsClient {
  return {
    track: vi.fn(),
    flush: vi.fn(async () => null),
    shutdown: vi.fn(async () => undefined),
  };
}

function makeApi(response: BarcodeLookupDto): Pick<MobileCatalogueApi, "barcodeLookup"> {
  return {
    barcodeLookup: vi.fn(async () => response),
  };
}

const localDto: BarcodeLookupDto = {
  barcode: "4600000000001",
  normalizedBarcode: "4600000000001",
  match: "local",
  confidence: "confirmed",
  freshness: "fresh",
  reason: null,
  product: {
    id: "p1", name: "Молоко", brand: null, packageText: null, imageUrl: null,
    nutrition: null, flags: [], bestOffer: null, barcode: "4600000000001", ingredientsText: null, offers: [], sourceUrls: [],
  },
  externalProduct: null,
};

describe("scanner controller", () => {
  it("emits barcode_scan_started + barcode_lookup_completed on a successful lookup", async () => {
    const analytics = makeAnalytics();
    const api = makeApi(localDto);
    const statuses: ScannerStatus[] = [];
    const controller = createScannerController({
      api,
      analytics,
      onStatusChange: (status) => statuses.push(status),
    });
    await controller.submit("4600000000001", "manual");
    expect(analytics.track).toHaveBeenNthCalledWith(1, "barcode_scan_started", { source: "manual" });
    expect(analytics.track).toHaveBeenNthCalledWith(2, "barcode_lookup_completed", {
      match: "local",
      confidence: "confirmed",
      source: "manual",
    });
    expect(statuses[statuses.length - 1]).toMatchObject({ kind: "result" });
  });

  it("debounces identical camera scans within the window", async () => {
    const analytics = makeAnalytics();
    const api = makeApi(localDto);
    let time = 1_000;
    const debouncer = createBarcodeDebouncer({ windowMs: 1000, now: () => time });
    const controller = createScannerController({ api, analytics, onStatusChange: () => {}, debouncer });
    await controller.submit("4600000000001", "camera");
    time = 1_500;
    await controller.submit("4600000000001", "camera");
    expect(api.barcodeLookup).toHaveBeenCalledTimes(1);
    expect(analytics.track).toHaveBeenCalledWith("barcode_scan_started", { source: "camera" });
    expect((analytics.track as ReturnType<typeof vi.fn>).mock.calls.filter((call) => call[0] === "barcode_scan_started")).toHaveLength(1);
  });

  it("emits barcode_scan_denied at most once per controller lifetime", () => {
    const analytics = makeAnalytics();
    const api = makeApi(localDto);
    const controller = createScannerController({ api, analytics, onStatusChange: () => {} });
    controller.markDenied("permission");
    controller.markDenied("permission");
    controller.markDenied("unavailable");
    const denials = (analytics.track as ReturnType<typeof vi.fn>).mock.calls.filter((call) => call[0] === "barcode_scan_denied");
    expect(denials).toHaveLength(1);
    expect(denials[0][1]).toEqual({ reason: "permission" });
  });

  it("does not debounce manual input", async () => {
    const analytics = makeAnalytics();
    const api = makeApi(localDto);
    const controller = createScannerController({ api, analytics, onStatusChange: () => {} });
    await controller.submit("4600000000001", "manual");
    await controller.submit("4600000000001", "manual");
    expect(api.barcodeLookup).toHaveBeenCalledTimes(2);
  });

  it("propagates fetch errors as an error status", async () => {
    const analytics = makeAnalytics();
    const api = {
      barcodeLookup: vi.fn(async () => {
        throw new Error("API 500: boom");
      }),
    };
    const statuses: ScannerStatus[] = [];
    const controller = createScannerController({
      api,
      analytics,
      onStatusChange: (status) => statuses.push(status),
    });
    await controller.submit("4600000000001", "manual");
    expect(statuses[statuses.length - 1]).toMatchObject({ kind: "error", message: expect.stringContaining("500") });
  });
});
