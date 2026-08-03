import { describe, expect, it, vi } from "vitest";
import { createAnalyticsClient } from "../client.js";
import type { FetchLike, TransportResponse } from "../../api/transport.js";

const installId = "018f6b2a-6f6e-4c60-9d7a-2f9d8f3aabcd";
const fixedNow = new Date("2026-08-03T12:00:00.000Z");

function okResponse(body: unknown): TransportResponse {
  return { ok: true, status: 202, json: async () => body };
}

function makeFetch(responseBody: unknown = { accepted: 1, duplicates: 0, rejected: 0 }): {
  fetchImpl: FetchLike;
  calls: Array<{ url: string; body: unknown }>;
} {
  const calls: Array<{ url: string; body: unknown }> = [];
  const fetchImpl: FetchLike = async (url, init) => {
    const raw = (init as { body?: string } | undefined)?.body;
    calls.push({ url, body: raw ? JSON.parse(raw) : undefined });
    return okResponse(responseBody);
  };
  return { fetchImpl, calls };
}

function makeUuidSource(): () => string {
  let counter = 0;
  return () => {
    counter += 1;
    return `018f6b2a-6f6e-4c60-9d7a-2f9d8f3a1${counter.toString().padStart(3, "0")}`;
  };
}

async function drainMicrotasks(rounds = 5): Promise<void> {
  for (let i = 0; i < rounds; i += 1) {
    await Promise.resolve();
  }
}

describe("createAnalyticsClient", () => {
  it("posts a valid envelope to /v1/events with client-generated eventIds", async () => {
    const { fetchImpl, calls } = makeFetch();
    const client = createAnalyticsClient({
      baseUrl: "http://api.local",
      client: "web",
      installId,
      appVersion: "0.1.0",
      fetchImpl,
      randomUUID: makeUuidSource(),
      now: () => fixedNow,
      flushIntervalMs: 0,
    });

    client.track("search_performed", { qLength: 4 });
    client.track("product_opened", { productId: "abc", source: "list" });
    await client.flush();

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("http://api.local/v1/events");
    expect(calls[0].body).toMatchObject({
      installId,
      client: "web",
      appVersion: "0.1.0",
      events: [
        { name: "search_performed", occurredAt: fixedNow.toISOString(), props: { qLength: 4 } },
        { name: "product_opened", occurredAt: fixedNow.toISOString(), props: { productId: "abc", source: "list" } },
      ],
    });
  });

  it("drops names outside the dictionary silently", async () => {
    const { fetchImpl, calls } = makeFetch();
    const client = createAnalyticsClient({
      baseUrl: "http://api.local",
      client: "web",
      installId,
      fetchImpl,
      randomUUID: makeUuidSource(),
      flushIntervalMs: 0,
    });

    // Cast at the seam: the caller might use TS bypass; we still refuse.
    (client.track as (name: string) => void)("page_ping");
    await client.flush();

    expect(calls).toHaveLength(0);
  });

  it("auto-flushes when the buffer reaches batchSize", async () => {
    const { fetchImpl, calls } = makeFetch();
    const client = createAnalyticsClient({
      baseUrl: "http://api.local",
      client: "web",
      installId,
      fetchImpl,
      randomUUID: makeUuidSource(),
      flushIntervalMs: 0,
      batchSize: 2,
    });

    client.track("search_performed", { qLength: 1 });
    expect(calls).toHaveLength(0);
    client.track("search_performed", { qLength: 2 });
    await drainMicrotasks();
    expect(calls).toHaveLength(1);
    expect((calls[0].body as { events: unknown[] }).events).toHaveLength(2);
  });

  it("shutdown flushes the tail and stops accepting new events", async () => {
    const { fetchImpl, calls } = makeFetch();
    const client = createAnalyticsClient({
      baseUrl: "http://api.local",
      client: "mobile",
      installId,
      fetchImpl,
      randomUUID: makeUuidSource(),
      flushIntervalMs: 0,
    });

    client.track("session_started");
    await client.shutdown();
    client.track("search_performed"); // should be ignored after shutdown
    await client.flush();

    expect(calls).toHaveLength(1);
    expect((calls[0].body as { events: unknown[] }).events).toHaveLength(1);
  });

  it("surfaces network failures through onFailure without recursing", async () => {
    const onFailure = vi.fn();
    const fetchImpl: FetchLike = async () => ({
      ok: false,
      status: 500,
      json: async () => ({}),
    });
    const client = createAnalyticsClient({
      baseUrl: "http://api.local",
      client: "web",
      installId,
      fetchImpl,
      randomUUID: makeUuidSource(),
      flushIntervalMs: 0,
      onFailure,
    });

    client.track("api_error", { endpoint: "/products", status: 500 });
    await client.flush();

    expect(onFailure).toHaveBeenCalledOnce();
    // A follow-up flush with no events must not re-enter onFailure.
    await client.flush();
    expect(onFailure).toHaveBeenCalledOnce();
  });

  it("caps the batch envelope at the shared max even if batchSize is inflated", async () => {
    const { fetchImpl, calls } = makeFetch();
    const client = createAnalyticsClient({
      baseUrl: "http://api.local",
      client: "web",
      installId,
      fetchImpl,
      randomUUID: makeUuidSource(),
      flushIntervalMs: 0,
      batchSize: 9999,
    });

    for (let i = 0; i < 51; i += 1) client.track("search_performed", { qLength: i });
    // First auto-flush drains 50; wait for its microtask chain before draining tail.
    await drainMicrotasks();
    await client.flush();
    expect(calls).toHaveLength(2);
    expect((calls[0].body as { events: unknown[] }).events).toHaveLength(50);
    expect((calls[1].body as { events: unknown[] }).events).toHaveLength(1);
  });
});
