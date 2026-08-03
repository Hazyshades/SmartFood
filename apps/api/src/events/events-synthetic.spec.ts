import { describe, expect, it } from "vitest";
import { computeEventsReport, formatEventsReport } from "./events-report.js";
import {
  generateSyntheticEvents,
  isSyntheticInstallId,
  SYNTHETIC_INSTALL_ID_PREFIX,
} from "./events-synthetic.js";

const NOW = new Date("2026-08-10T12:00:00.000Z");
const SEVEN_DAYS_AGO = new Date(NOW.getTime() - 7 * 24 * 60 * 60 * 1000);

describe("generateSyntheticEvents", () => {
  it("is deterministic for the same seed", () => {
    const a = generateSyntheticEvents({ seed: 42, days: 7, installs: 20, now: NOW });
    const b = generateSyntheticEvents({ seed: 42, days: 7, installs: 20, now: NOW });
    expect(a).toEqual(b);
  });

  it("differs when the seed changes", () => {
    const a = generateSyntheticEvents({ seed: 42, days: 7, installs: 20, now: NOW });
    const b = generateSyntheticEvents({ seed: 7, days: 7, installs: 20, now: NOW });
    expect(a).not.toEqual(b);
  });

  it("tags every install with the synthetic prefix", () => {
    const rows = generateSyntheticEvents({ seed: 42, days: 7, installs: 30, now: NOW });
    for (const row of rows) {
      expect(isSyntheticInstallId(row.installId)).toBe(true);
      expect(row.installId.startsWith(SYNTHETIC_INSTALL_ID_PREFIX)).toBe(true);
    }
  });

  it("keeps every occurredAt inside the requested window", () => {
    const rows = generateSyntheticEvents({ seed: 42, days: 7, installs: 40, now: NOW });
    for (const row of rows) {
      expect(row.occurredAt.getTime()).toBeGreaterThanOrEqual(SEVEN_DAYS_AGO.getTime());
      expect(row.occurredAt.getTime()).toBeLessThanOrEqual(NOW.getTime());
    }
  });

  it("emits both web and mobile events", () => {
    const rows = generateSyntheticEvents({ seed: 42, days: 7, installs: 30, now: NOW });
    const clients = new Set(rows.map((row) => row.client));
    expect(clients.has("web")).toBe(true);
    expect(clients.has("mobile")).toBe(true);
  });

  it("produces a non-empty funnel report that time-to-detail can compute", () => {
    const rows = generateSyntheticEvents({ seed: 42, days: 7, installs: 30, now: NOW });
    const report = computeEventsReport(rows, { periodDays: 7, since: SEVEN_DAYS_AGO });
    expect(report.funnel.total.search_performed.events).toBeGreaterThan(0);
    expect(report.funnel.total.product_opened.events).toBeGreaterThan(0);
    expect(report.timeToDetail.total).not.toBeNull();
    expect(report.timeToDetail.total).toBeGreaterThan(0);
    expect(report.health.total.api_error).toBeGreaterThanOrEqual(0);
  });

  it("returns no events when installs is zero", () => {
    const rows = generateSyntheticEvents({ seed: 42, days: 7, installs: 0, now: NOW });
    expect(rows).toEqual([]);
  });

  it("rejects a non-positive window", () => {
    expect(() => generateSyntheticEvents({ seed: 42, days: 0, installs: 10, now: NOW })).toThrow(/days must be positive/);
  });

  it("csv formatter renders per-client rows for every funnel step", () => {
    const rows = generateSyntheticEvents({ seed: 42, days: 7, installs: 30, now: NOW });
    const report = computeEventsReport(rows, { periodDays: 7, since: SEVEN_DAYS_AGO });
    const csv = formatEventsReport(report, "csv").split("\n");
    expect(csv[0]).toBe("client,step,events,uniqueInstalls,medianSecondsToDetail");
    // 3 clients (all, web, mobile) × 3 steps
    expect(csv).toHaveLength(1 + 3 * 3);
  });
});
