import type { EventClient, EventProps, ProductEventName, RetailerCode } from "@smartfood/shared";
import type { EventsReportRow } from "./events-report.js";

/**
 * Every synthetic install id carries this prefix so the CLI can purge or
 * exclude synthetic data without touching real beta events. Never remove or
 * rename it: baseline reports rely on this being the only tag for test data.
 */
export const SYNTHETIC_INSTALL_ID_PREFIX = "synthetic-";

export function isSyntheticInstallId(installId: string): boolean {
  return installId.startsWith(SYNTHETIC_INSTALL_ID_PREFIX);
}

export interface SyntheticEventsOptions {
  seed: number;
  days: number;
  installs: number;
  now: Date;
}

interface JourneyContext {
  installId: string;
  client: EventClient;
  sessionStart: Date;
  rng: () => number;
}

interface EmittedEvent {
  name: ProductEventName;
  offsetSeconds: number;
  props: EventProps;
}

interface JourneyPlan {
  id: string;
  weight: number;
  build(context: JourneyContext): EmittedEvent[];
}

const RETAILER_CODES: RetailerCode[] = ["pyaterochka", "kuper", "metro"];

/**
 * Journey distribution reflects the shape we expect the R3 beta to see:
 * more "opened a product" than "reached a store link", plus a small slice of
 * failure/stale paths so the health counters and api_error_rate are non-zero.
 * Weights sum to 100 for readability; they do not need to be normalized.
 */
const JOURNEYS: JourneyPlan[] = [
  {
    id: "full_purchase_intent",
    weight: 25,
    build({ rng }) {
      return [
        { name: "session_started", offsetSeconds: 0, props: {} },
        buildSearch(rng, 5, true, 8),
        buildProductOpened(rng, "list", 22),
        buildStoreLinkClicked(rng, 40),
      ];
    },
  },
  {
    id: "compared_two_then_bought",
    weight: 15,
    build({ rng }) {
      return [
        { name: "session_started", offsetSeconds: 0, props: {} },
        buildSearch(rng, 6, true, 12),
        buildProductOpened(rng, "list", 25),
        buildProductOpened(rng, "list", 45),
        { name: "comparison_viewed", offsetSeconds: 62, props: { itemCount: 2 } },
        buildProductOpened(rng, "compare", 80),
        buildStoreLinkClicked(rng, 100),
      ];
    },
  },
  {
    id: "compared_three_then_bounced",
    weight: 10,
    build({ rng }) {
      return [
        { name: "session_started", offsetSeconds: 0, props: {} },
        buildSearch(rng, 8, true, 14),
        buildProductOpened(rng, "list", 30),
        buildProductOpened(rng, "list", 55),
        buildProductOpened(rng, "list", 78),
        { name: "comparison_viewed", offsetSeconds: 95, props: { itemCount: 3 } },
      ];
    },
  },
  {
    id: "dropped_after_product",
    weight: 20,
    build({ rng }) {
      return [
        { name: "session_started", offsetSeconds: 0, props: {} },
        buildSearch(rng, 3, false, 6),
        buildProductOpened(rng, "list", 18),
      ];
    },
  },
  {
    id: "dropped_after_search",
    weight: 15,
    build({ rng }) {
      return [
        { name: "session_started", offsetSeconds: 0, props: {} },
        buildSearch(rng, 2, false, 4),
      ];
    },
  },
  {
    id: "saw_stale_then_left",
    weight: 10,
    build({ rng }) {
      return [
        { name: "session_started", offsetSeconds: 0, props: {} },
        buildSearch(rng, 4, false, 5),
        { name: "stale_data_shown", offsetSeconds: 7, props: { screen: "catalogue" } },
        buildProductOpened(rng, "list", 20),
      ];
    },
  },
  {
    id: "hit_error_and_left",
    weight: 5,
    build(): EmittedEvent[] {
      return [
        { name: "session_started", offsetSeconds: 0, props: {} },
        {
          name: "api_error",
          offsetSeconds: 8,
          props: { endpoint: "/products", status: 500 },
        },
      ];
    },
  },
];

/**
 * Deterministic event fixture used by the CLI in both dry-run mode and real
 * DB seeding. Never returns rows whose install id fails
 * `isSyntheticInstallId`, so downstream purge/exclusion queries stay tight.
 */
export function generateSyntheticEvents(options: SyntheticEventsOptions): EventsReportRow[] {
  if (options.installs <= 0) return [];
  if (options.days <= 0) throw new Error("days must be positive");

  const rng = mulberry32(options.seed);
  const windowMs = options.days * 24 * 60 * 60 * 1000;
  const now = options.now.getTime();
  const rows: EventsReportRow[] = [];

  for (let i = 0; i < options.installs; i += 1) {
    const installId = `${SYNTHETIC_INSTALL_ID_PREFIX}${(i + 1).toString().padStart(4, "0")}`;
    const client: EventClient = rng() < 0.6 ? "web" : "mobile";
    // Session starts at any point in the window, minus a small tail so the
    // last event of the journey still lands inside `[now - windowMs, now]`.
    const journey = pickJourney(rng);
    const journeySpanSeconds = journey.build({ installId, client, sessionStart: options.now, rng: () => 0.5 })
      .reduce((max, event) => Math.max(max, event.offsetSeconds), 0);
    const latestStart = now - Math.max(journeySpanSeconds * 1000, 60_000);
    const earliestStart = now - windowMs;
    const sessionStartMs = earliestStart + Math.floor(rng() * (latestStart - earliestStart));
    const sessionStart = new Date(sessionStartMs);
    for (const event of journey.build({ installId, client, sessionStart, rng })) {
      rows.push({
        name: event.name,
        client,
        installId,
        occurredAt: new Date(sessionStartMs + event.offsetSeconds * 1000),
        props: event.props,
      });
    }
  }

  return rows.sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());
}

function pickJourney(rng: () => number): JourneyPlan {
  const totalWeight = JOURNEYS.reduce((sum, plan) => sum + plan.weight, 0);
  let ticket = rng() * totalWeight;
  for (const plan of JOURNEYS) {
    ticket -= plan.weight;
    if (ticket <= 0) return plan;
  }
  return JOURNEYS[JOURNEYS.length - 1];
}

function buildSearch(rng: () => number, qLength: number, hasFilters: boolean, offsetSeconds: number): EmittedEvent {
  return {
    name: "search_performed",
    offsetSeconds: jitter(rng, offsetSeconds, 3),
    props: { qLength, hasFilters },
  };
}

function buildProductOpened(rng: () => number, source: "list" | "compare", offsetSeconds: number): EmittedEvent {
  return {
    name: "product_opened",
    offsetSeconds: jitter(rng, offsetSeconds, 4),
    props: {
      productId: `p-${Math.floor(rng() * 9999).toString().padStart(4, "0")}`,
      source,
    },
  };
}

function buildStoreLinkClicked(rng: () => number, offsetSeconds: number): EmittedEvent {
  const retailer = RETAILER_CODES[Math.floor(rng() * RETAILER_CODES.length)];
  return {
    name: "store_link_clicked",
    offsetSeconds: jitter(rng, offsetSeconds, 5),
    props: { retailerCode: retailer },
  };
}

/**
 * ±`spreadSeconds` around `base`, never negative and never zero (a zero
 * offset would collide with the seed `session_started` event and make
 * time-to-detail bookkeeping ambiguous).
 */
function jitter(rng: () => number, base: number, spreadSeconds: number): number {
  const delta = Math.floor(rng() * (spreadSeconds * 2 + 1)) - spreadSeconds;
  const value = base + delta;
  return value <= 0 ? 1 : value;
}

/**
 * Small deterministic PRNG (Mulberry32). Not for cryptography — the seeder
 * only needs reproducible fixtures across dev machines and CI.
 */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
