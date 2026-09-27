import { describe, expect, it } from "vitest";
import { productEventNames } from "@smartfood/shared";
import { computeEventsReport, type EventsReportRow } from "./events-report.js";

const SINCE = new Date("2026-08-01T00:00:00.000Z");

function row(name: string, overrides: Partial<EventsReportRow> = {}): EventsReportRow {
  return {
    name,
    client: "mobile",
    installId: "018f6b2a-6f6e-4c60-9d7a-2f9d8f3a1b22",
    occurredAt: new Date("2026-08-02T00:00:00.000Z"),
    props: {},
    ...overrides,
  };
}

describe("computeEventsReport totals", () => {
  it("counts every event in the shared dictionary, not a hardcoded subset", () => {
    const report = computeEventsReport([], { periodDays: 7, since: SINCE });

    expect(Object.keys(report.totalsByName).sort()).toEqual([...productEventNames].sort());
  });

  it("does not silently drop the R4 barcode and list events", () => {
    const r4Names = [
      "barcode_scan_started",
      "barcode_lookup_completed",
      "barcode_scan_denied",
      "saved_toggled",
      "shopping_list_item_added",
      "shopping_list_item_checked",
      "preferences_updated",
    ] as const;

    const report = computeEventsReport(r4Names.map((name) => row(name)), { periodDays: 7, since: SINCE });

    for (const name of r4Names) {
      expect(report.totalsByName[name]).toBe(1);
    }
  });

  it("ignores a name that is not in the dictionary", () => {
    const report = computeEventsReport([row("not_a_real_event")], { periodDays: 7, since: SINCE });

    expect(Object.keys(report.totalsByName).sort()).toEqual([...productEventNames].sort());
    expect(Object.values(report.totalsByName).every((count) => count === 0)).toBe(true);
  });
});
