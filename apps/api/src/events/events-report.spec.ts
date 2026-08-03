import { describe, expect, it } from "vitest";
import {
  computeEventsReport,
  formatEventsReport,
  type EventsReportRow,
} from "./events-report.js";

const reportFixture: EventsReportRow[] = [
  { name: "session_started", client: "web", installId: "web-a", occurredAt: new Date("2026-08-01T12:00:00.000Z"), props: {} },
  { name: "search_performed", client: "web", installId: "web-a", occurredAt: new Date("2026-08-01T12:00:00.000Z"), props: {} },
  { name: "product_opened", client: "web", installId: "web-a", occurredAt: new Date("2026-08-01T12:00:10.000Z"), props: {} },
  { name: "store_link_clicked", client: "web", installId: "web-a", occurredAt: new Date("2026-08-01T12:00:11.000Z"), props: {} },
  { name: "stale_data_shown", client: "web", installId: "web-a", occurredAt: new Date("2026-08-01T12:00:12.000Z"), props: {} },
  { name: "session_started", client: "web", installId: "web-b", occurredAt: new Date("2026-08-01T12:00:00.000Z"), props: {} },
  { name: "search_performed", client: "web", installId: "web-b", occurredAt: new Date("2026-08-01T12:00:00.000Z"), props: {} },
  { name: "product_opened", client: "web", installId: "web-b", occurredAt: new Date("2026-08-01T12:00:20.000Z"), props: {} },
  { name: "api_error", client: "web", installId: "web-b", occurredAt: new Date("2026-08-01T12:00:21.000Z"), props: {} },
  { name: "session_started", client: "web", installId: "web-c", occurredAt: new Date("2026-08-01T12:00:00.000Z"), props: {} },
  { name: "search_performed", client: "web", installId: "web-c", occurredAt: new Date("2026-08-01T12:00:00.000Z"), props: {} },
  { name: "product_opened", client: "web", installId: "web-c", occurredAt: new Date("2026-08-01T12:00:30.000Z"), props: {} },
  { name: "session_started", client: "web", installId: "web-d", occurredAt: new Date("2026-08-01T12:00:00.000Z"), props: {} },
  { name: "search_performed", client: "web", installId: "web-d", occurredAt: new Date("2026-08-01T12:00:00.000Z"), props: {} },
  { name: "session_started", client: "mobile", installId: "mobile-a", occurredAt: new Date("2026-08-01T12:00:00.000Z"), props: {} },
  { name: "search_performed", client: "mobile", installId: "mobile-a", occurredAt: new Date("2026-08-01T12:00:00.000Z"), props: {} },
  { name: "product_opened", client: "mobile", installId: "mobile-a", occurredAt: new Date("2026-08-01T12:00:40.000Z"), props: {} },
  { name: "store_link_clicked", client: "mobile", installId: "mobile-a", occurredAt: new Date("2026-08-01T12:00:41.000Z"), props: {} },
  { name: "stale_data_shown", client: "mobile", installId: "mobile-a", occurredAt: new Date("2026-08-01T12:00:42.000Z"), props: {} },
  { name: "session_started", client: "mobile", installId: "mobile-b", occurredAt: new Date("2026-08-01T12:00:00.000Z"), props: {} },
  { name: "search_performed", client: "mobile", installId: "mobile-b", occurredAt: new Date("2026-08-01T12:00:00.000Z"), props: {} },
  { name: "api_error", client: "mobile", installId: "mobile-b", occurredAt: new Date("2026-08-01T12:00:01.000Z"), props: {} },
];

describe("computeEventsReport", () => {
  it("breaks funnel and health counters down by client", () => {
    const report = computeEventsReport(reportFixture, {
      periodDays: 7,
      since: new Date("2026-07-25T00:00:00.000Z"),
    });

    expect(report.funnel.total).toEqual({
      search_performed: { events: 6, uniqueInstalls: 6 },
      product_opened: { events: 4, uniqueInstalls: 4 },
      store_link_clicked: { events: 2, uniqueInstalls: 2 },
    });
    expect(report.funnel.byClient.web).toEqual({
      search_performed: { events: 4, uniqueInstalls: 4 },
      product_opened: { events: 3, uniqueInstalls: 3 },
      store_link_clicked: { events: 1, uniqueInstalls: 1 },
    });
    expect(report.funnel.byClient.mobile).toEqual({
      search_performed: { events: 2, uniqueInstalls: 2 },
      product_opened: { events: 1, uniqueInstalls: 1 },
      store_link_clicked: { events: 1, uniqueInstalls: 1 },
    });
    expect(report.health).toEqual({
      total: { stale_data_shown: 2, api_error: 2 },
      byClient: {
        web: { stale_data_shown: 1, api_error: 1 },
        mobile: { stale_data_shown: 1, api_error: 1 },
      },
    });
  });

  it("uses the median of each install's first search-to-detail duration", () => {
    const report = computeEventsReport(reportFixture, {
      periodDays: 7,
      since: new Date("2026-07-25T00:00:00.000Z"),
    });

    expect(report.timeToDetail.byClient.web).toBe(20);
    expect(report.timeToDetail.byClient.mobile).toBe(40);
    expect(report.timeToDetail.total).toBe(25);
  });

  it("uses the numeric mean of the central durations for an even median", () => {
    const events: EventsReportRow[] = [
      { name: "search_performed", client: "web", installId: "a", occurredAt: new Date("2026-08-01T12:00:00.000Z"), props: {} },
      { name: "product_opened", client: "web", installId: "a", occurredAt: new Date("2026-08-01T12:00:10.000Z"), props: {} },
      { name: "search_performed", client: "web", installId: "b", occurredAt: new Date("2026-08-01T12:00:00.000Z"), props: {} },
      { name: "product_opened", client: "web", installId: "b", occurredAt: new Date("2026-08-01T12:00:20.000Z"), props: {} },
      { name: "search_performed", client: "web", installId: "c", occurredAt: new Date("2026-08-01T12:00:00.000Z"), props: {} },
      { name: "product_opened", client: "web", installId: "c", occurredAt: new Date("2026-08-01T12:00:30.000Z"), props: {} },
      { name: "search_performed", client: "web", installId: "d", occurredAt: new Date("2026-08-01T12:00:00.000Z"), props: {} },
      { name: "product_opened", client: "web", installId: "d", occurredAt: new Date("2026-08-01T12:00:40.000Z"), props: {} },
    ];

    const report = computeEventsReport(events, {
      periodDays: 7,
      since: new Date("2026-07-25T00:00:00.000Z"),
    });

    expect(report.timeToDetail.byClient.web).toBe(25);
  });

  it("formats a flat CSV row for every client and funnel step", () => {
    const report = computeEventsReport(reportFixture, {
      periodDays: 7,
      since: new Date("2026-07-25T00:00:00.000Z"),
    });

    expect(formatEventsReport(report, "csv").split("\n")).toEqual([
      "client,step,events,uniqueInstalls,medianSecondsToDetail",
      "all,search_performed,6,6,25",
      "all,product_opened,4,4,25",
      "all,store_link_clicked,2,2,25",
      "web,search_performed,4,4,20",
      "web,product_opened,3,3,20",
      "web,store_link_clicked,1,1,20",
      "mobile,search_performed,2,2,40",
      "mobile,product_opened,1,1,40",
      "mobile,store_link_clicked,1,1,40",
    ]);
  });
});
