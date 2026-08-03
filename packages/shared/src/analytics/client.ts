import {
  EVENTS_BATCH_MAX,
  eventsAckSchema,
  productEventNames,
  type EventClient,
  type EventsAckDto,
  type ProductEvent,
  type ProductEventName,
} from "../events/schema.js";
import type { FetchLike } from "../api/transport.js";
import { defaultRandomUUID } from "./install.js";
import { withV1Base } from "../api/catalogue-client.js";

export type EventProps = Record<string, string | number | boolean | null>;

export interface AnalyticsClient {
  /** Enqueue a beta funnel event. Silent if `name` is not in the dictionary. */
  track(name: ProductEventName, props?: EventProps): void;
  /** Immediately flush any buffered events to `/v1/events`. */
  flush(): Promise<EventsAckDto | null>;
  /** Flush and stop any pending timers. Safe to call on unmount / app close. */
  shutdown(): Promise<void>;
}

export interface AnalyticsClientOptions {
  baseUrl: string;
  client: EventClient;
  installId: string;
  sessionId?: string;
  appVersion?: string;
  /** Flush when buffer reaches this many events. Default 20, hard max 50. */
  batchSize?: number;
  /** Auto-flush interval in ms; 0 disables the timer. Default 15_000. */
  flushIntervalMs?: number;
  fetchImpl?: FetchLike;
  randomUUID?: () => string;
  now?: () => Date;
  /** Called when a flush fails; MUST NOT itself call `track` to avoid loops. */
  onFailure?: (error: Error) => void;
}

const DEFAULT_BATCH_SIZE = 20;
const DEFAULT_FLUSH_INTERVAL_MS = 15_000;
const KNOWN_EVENT_NAMES: Record<string, true> = Object.fromEntries(
  productEventNames.map((name) => [name, true]),
);

/**
 * Opaque timer handle for the cross-runtime auto-flush. `setInterval` returns
 * `NodeJS.Timeout` under `@types/node` and `number` in the browser bundle;
 * naming it once keeps the runtime handling in one place.
 */
type IntervalHandle = ReturnType<typeof setInterval>;

/**
 * Buffers dictionary events and flushes them to `POST /v1/events` in batches.
 * At-least-once by construction: repeated flushes of the same buffer are safe
 * because every event carries a client-generated `eventId` that the API
 * de-duplicates.
 *
 * The client is deliberately transport-only. It knows nothing about React,
 * storage, or platform APIs: React/Expo integration lives in the app layer.
 */
export function createAnalyticsClient(options: AnalyticsClientOptions): AnalyticsClient {
  const batchSize = Math.min(Math.max(options.batchSize ?? DEFAULT_BATCH_SIZE, 1), EVENTS_BATCH_MAX);
  const flushIntervalMs = options.flushIntervalMs ?? DEFAULT_FLUSH_INTERVAL_MS;
  const fetchImpl: FetchLike = options.fetchImpl ?? (globalThis.fetch as FetchLike);
  const randomUUID = options.randomUUID ?? defaultRandomUUID;
  const now = options.now ?? (() => new Date());
  const endpoint = `${withV1Base(options.baseUrl)}/events`;

  let buffer: ProductEvent[] = [];
  let timer: IntervalHandle | null = null;
  let stopped = false;
  let inFlight: Promise<EventsAckDto | null> | null = null;

  function scheduleTimer(): void {
    if (timer !== null || flushIntervalMs <= 0 || stopped) return;
    const handle = setInterval(() => {
      // Fire-and-forget; onFailure is the only visible surface for errors.
      void flush();
    }, flushIntervalMs);
    timer = handle;
    // Never keep a Node process alive just to ship analytics.
    if (typeof handle === "object" && handle !== null && "unref" in handle && typeof handle.unref === "function") {
      handle.unref();
    }
  }

  function clearTimer(): void {
    if (timer === null) return;
    clearInterval(timer);
    timer = null;
  }

  async function post(events: ProductEvent[]): Promise<EventsAckDto | null> {
    const envelope = {
      installId: options.installId,
      sessionId: options.sessionId ?? null,
      client: options.client,
      appVersion: options.appVersion ?? null,
      events,
    };
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(envelope),
    } as unknown);
    if (!response.ok) {
      throw new Error(`Analytics ${response.status}: ${endpoint}`);
    }
    const parsed = eventsAckSchema.safeParse(await response.json());
    return parsed.success ? parsed.data : null;
  }

  async function flushNow(): Promise<EventsAckDto | null> {
    if (buffer.length === 0) return null;
    const drained = buffer;
    buffer = [];
    try {
      return await post(drained);
    } catch (error) {
      // Do not re-enqueue: the retry model is "next batch will include a
      // session_started/whatever". Retrying indefinitely would risk unbounded
      // buffer growth if the API is down; explicit `onFailure` handles surface.
      const wrapped = error instanceof Error ? error : new Error(String(error));
      options.onFailure?.(wrapped);
      return null;
    }
  }

  async function flush(): Promise<EventsAckDto | null> {
    if (inFlight !== null) return inFlight;
    inFlight = flushNow();
    try {
      return await inFlight;
    } finally {
      inFlight = null;
    }
  }

  function track(name: ProductEventName, props: EventProps = {}): void {
    if (stopped) return;
    // Unknown names are silently dropped: we deliberately never send a name
    // outside the shared dictionary, even by mistake.
    if (KNOWN_EVENT_NAMES[name] !== true) return;
    buffer.push({
      eventId: randomUUID(),
      name,
      occurredAt: now().toISOString(),
      props,
    });
    scheduleTimer();
    if (buffer.length >= batchSize) {
      void flush();
    }
  }

  return {
    track,
    flush,
    async shutdown() {
      stopped = true;
      clearTimer();
      await flush();
    },
  };
}
