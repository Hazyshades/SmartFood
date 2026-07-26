import { describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service.js";
import { EventsService } from "./events.service.js";

const envelope = {
  installId: "018f6b2a-6f6e-4c60-9d7a-2f9d8f3a1b22",
  sessionId: null,
  client: "web" as const,
  appVersion: null,
  events: [] as unknown[],
};

const event = (suffix: string, overrides: Record<string, unknown> = {}) => ({
  eventId: `018f6b2a-6f6e-4c60-9d7a-2f9d8f3a1${suffix}`,
  name: "search_performed",
  occurredAt: "2026-07-26T12:00:00.000Z",
  props: { qLength: 3 },
  ...overrides,
});

describe("EventsService", () => {
  it("persists valid events and acknowledges counts", async () => {
    const createMany = vi.fn(async ({ data }: { data: unknown[] }) => ({ count: data.length }));
    const service = new EventsService({ productEvent: { createMany } } as unknown as PrismaService);

    const ack = await service.ingest({ ...envelope, events: [event("b01"), event("b02"), event("b03")] });

    expect(ack).toEqual({ accepted: 3, duplicates: 0, rejected: 0 });
    const rows = createMany.mock.calls[0][0].data as Record<string, unknown>[];
    expect(rows).toHaveLength(3);
    expect(rows[0].occurredAt).toBeInstanceOf(Date);
    expect(createMany.mock.calls[0][0]).toMatchObject({ skipDuplicates: true });
  });

  it("persists only the whitelisted columns - no IP or extra fields", async () => {
    const createMany = vi.fn(async ({ data }: { data: unknown[] }) => ({ count: data.length }));
    const service = new EventsService({ productEvent: { createMany } } as unknown as PrismaService);

    await service.ingest({ ...envelope, events: [event("b04")] });

    const row = (createMany.mock.calls[0][0].data as Record<string, unknown>[])[0];
    expect(Object.keys(row).sort()).toEqual([
      "appVersion",
      "client",
      "eventId",
      "installId",
      "name",
      "occurredAt",
      "props",
      "sessionId",
    ]);
  });

  it("rejects invalid items individually without failing the batch", async () => {
    const createMany = vi.fn(async ({ data }: { data: unknown[] }) => ({ count: data.length }));
    const service = new EventsService({ productEvent: { createMany } } as unknown as PrismaService);

    const ack = await service.ingest({
      ...envelope,
      events: [event("b05"), event("b06", { name: "not_in_dictionary" }), event("b07", { extra: "field" })],
    });

    expect(ack).toEqual({ accepted: 1, duplicates: 0, rejected: 2 });
    expect(createMany.mock.calls[0][0].data).toHaveLength(1);
  });

  it("reports re-delivered eventIds as duplicates, not new rows", async () => {
    // skipDuplicates: the unique index on eventId absorbs the second delivery.
    const createMany = vi.fn(async () => ({ count: 1 }));
    const service = new EventsService({ productEvent: { createMany } } as unknown as PrismaService);

    const ack = await service.ingest({ ...envelope, events: [event("b08"), event("b09")] });

    expect(ack).toEqual({ accepted: 1, duplicates: 1, rejected: 0 });
  });

  it("skips the database entirely when no events are valid", async () => {
    const createMany = vi.fn();
    const service = new EventsService({ productEvent: { createMany } } as unknown as PrismaService);

    const ack = await service.ingest({ ...envelope, events: [{ bogus: true }] });

    expect(ack).toEqual({ accepted: 0, duplicates: 0, rejected: 1 });
    expect(createMany).not.toHaveBeenCalled();
  });
});
