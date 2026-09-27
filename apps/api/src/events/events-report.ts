import {
  eventClients,
  productEventNames,
  type EventClient,
  type EventProps,
  type ProductEventName,
} from "@smartfood/shared";

const FUNNEL_STEPS = ["search_performed", "product_opened", "store_link_clicked"] as const;
const HEALTH_EVENT_NAMES = ["stale_data_shown", "api_error"] as const;

type FunnelStep = (typeof FUNNEL_STEPS)[number];
type HealthEventName = (typeof HEALTH_EVENT_NAMES)[number];
type ClientOrTotal = EventClient | "all";

export interface EventsReportRow {
  name: string;
  client: string;
  installId: string;
  occurredAt: Date;
  props: EventProps;
}

export interface FunnelStepReport {
  events: number;
  uniqueInstalls: number;
}

export type FunnelByStep = Record<FunnelStep, FunnelStepReport>;

export type HealthReport = Record<HealthEventName, number>;

export interface MedianTimeToDetailReport {
  total: number | null;
  byClient: Record<EventClient, number | null>;
}

export interface EventsReport {
  periodDays: number;
  since: string;
  totalsByName: Record<ProductEventName, number>;
  health: {
    total: HealthReport;
    byClient: Record<EventClient, HealthReport>;
  };
  funnel: {
    total: FunnelByStep;
    byClient: Record<EventClient, FunnelByStep>;
  };
  timeToDetail: MedianTimeToDetailReport;
  funnelByStep: FunnelByStep;
}

interface FirstEventTimes {
  searchPerformedAt?: number;
  productOpenedAt?: number;
}

function computeMedian(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }

  values.sort((left, right) => left - right);
  const middle = Math.floor(values.length / 2);
  if (values.length % 2 === 1) {
    return values[middle];
  }

  return (values[middle - 1] + values[middle]) / 2;
}

export function computeEventsReport(
  events: EventsReportRow[],
  options: { periodDays: number; since: Date },
): EventsReport {
  const totalsByName = Object.fromEntries(
    productEventNames.map((name) => [name, 0]),
  ) as Record<ProductEventName, number>;
  const funnel: EventsReport["funnel"] = {
    total: {
      search_performed: { events: 0, uniqueInstalls: 0 },
      product_opened: { events: 0, uniqueInstalls: 0 },
      store_link_clicked: { events: 0, uniqueInstalls: 0 },
    },
    byClient: {
      web: {
        search_performed: { events: 0, uniqueInstalls: 0 },
        product_opened: { events: 0, uniqueInstalls: 0 },
        store_link_clicked: { events: 0, uniqueInstalls: 0 },
      },
      mobile: {
        search_performed: { events: 0, uniqueInstalls: 0 },
        product_opened: { events: 0, uniqueInstalls: 0 },
        store_link_clicked: { events: 0, uniqueInstalls: 0 },
      },
    },
  };
  const health: EventsReport["health"] = {
    total: { stale_data_shown: 0, api_error: 0 },
    byClient: {
      web: { stale_data_shown: 0, api_error: 0 },
      mobile: { stale_data_shown: 0, api_error: 0 },
    },
  };
  const uniqueInstalls: Record<ClientOrTotal, Record<FunnelStep, Set<string>>> = {
    all: {
      search_performed: new Set<string>(),
      product_opened: new Set<string>(),
      store_link_clicked: new Set<string>(),
    },
    web: {
      search_performed: new Set<string>(),
      product_opened: new Set<string>(),
      store_link_clicked: new Set<string>(),
    },
    mobile: {
      search_performed: new Set<string>(),
      product_opened: new Set<string>(),
      store_link_clicked: new Set<string>(),
    },
  };
  const firstEventsByClient: Record<EventClient, Map<string, FirstEventTimes>> = {
    web: new Map<string, FirstEventTimes>(),
    mobile: new Map<string, FirstEventTimes>(),
  };

  for (const event of events) {
    if (event.client !== "web" && event.client !== "mobile") {
      continue;
    }
    const client = event.client;

    // Unknown names are rejected, but every name in the dictionary is counted:
    // the guard must not be a second, divergent list of event names.
    if (event.name in totalsByName) {
      totalsByName[event.name as ProductEventName] += 1;
    }

    if (event.name === "stale_data_shown" || event.name === "api_error") {
      health.total[event.name] += 1;
      health.byClient[client][event.name] += 1;
    }

    if (
      event.name === "search_performed" ||
      event.name === "product_opened" ||
      event.name === "store_link_clicked"
    ) {
      const step = event.name;
      funnel.total[step].events += 1;
      funnel.byClient[client][step].events += 1;
      uniqueInstalls.all[step].add(event.installId);
      uniqueInstalls[client][step].add(event.installId);
    }

    if (event.name === "search_performed" || event.name === "product_opened") {
      const occurredAt = event.occurredAt.getTime();
      const byInstall = firstEventsByClient[client];
      let firstEvents = byInstall.get(event.installId);
      if (!firstEvents) {
        firstEvents = {};
        byInstall.set(event.installId, firstEvents);
      }

      if (
        event.name === "search_performed" &&
        (firstEvents.searchPerformedAt === undefined || occurredAt < firstEvents.searchPerformedAt)
      ) {
        firstEvents.searchPerformedAt = occurredAt;
      }
      if (
        event.name === "product_opened" &&
        (firstEvents.productOpenedAt === undefined || occurredAt < firstEvents.productOpenedAt)
      ) {
        firstEvents.productOpenedAt = occurredAt;
      }
    }
  }

  for (const step of FUNNEL_STEPS) {
    funnel.total[step].uniqueInstalls = uniqueInstalls.all[step].size;
    for (const client of eventClients) {
      funnel.byClient[client][step].uniqueInstalls = uniqueInstalls[client][step].size;
    }
  }

  const timeToDetailByClient: Record<EventClient, number | null> = { web: null, mobile: null };
  const timeToDetailTotal: number[] = [];
  for (const client of eventClients) {
    const durations: number[] = [];
    for (const firstEvents of firstEventsByClient[client].values()) {
      if (firstEvents.searchPerformedAt !== undefined && firstEvents.productOpenedAt !== undefined) {
        durations.push((firstEvents.productOpenedAt - firstEvents.searchPerformedAt) / 1000);
      }
    }
    timeToDetailByClient[client] = computeMedian(durations);
    timeToDetailTotal.push(...durations);
  }

  return {
    periodDays: options.periodDays,
    since: options.since.toISOString(),
    totalsByName,
    health,
    funnel,
    timeToDetail: {
      total: computeMedian(timeToDetailTotal),
      byClient: timeToDetailByClient,
    },
    funnelByStep: funnel.total,
  };
}

export function formatEventsReport(report: EventsReport, format: "json" | "csv"): string {
  if (format === "json") {
    return JSON.stringify(report, null, 2);
  }

  const rows = ["client,step,events,uniqueInstalls,medianSecondsToDetail"];
  for (const client of ["all", ...eventClients] as ClientOrTotal[]) {
    const funnelByStep = client === "all" ? report.funnel.total : report.funnel.byClient[client];
    const medianSeconds =
      client === "all" ? report.timeToDetail.total : report.timeToDetail.byClient[client];
    for (const step of FUNNEL_STEPS) {
      rows.push(
        [
          client,
          step,
          funnelByStep[step].events,
          funnelByStep[step].uniqueInstalls,
          medianSeconds ?? "",
        ].join(","),
      );
    }
  }

  return rows.join("\n");
}
