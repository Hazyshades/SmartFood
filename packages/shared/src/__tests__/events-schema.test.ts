import { describe, expect, it } from "vitest";
import {
  EVENTS_BATCH_MAX,
  EVENT_PROPS_MAX_BYTES,
  eventsEnvelopeBaseSchema,
  eventsEnvelopeSchema,
  productEventSchema,
} from "../events/schema.js";

const validEvent = {
  eventId: "018f6b2a-6f6e-4c60-9d7a-2f9d8f3a1b11",
  name: "search_performed",
  occurredAt: "2026-07-26T12:00:00.000Z",
  props: { qLength: 5, hasFilters: true },
};

const validEnvelope = {
  installId: "018f6b2a-6f6e-4c60-9d7a-2f9d8f3a1b22",
  client: "web",
  events: [validEvent],
};

describe("productEventSchema", () => {
  it("accepts a dictionary event and defaults props", () => {
    const parsed = productEventSchema.parse({ ...validEvent, props: undefined });
    expect(parsed.name).toBe("search_performed");
    expect(parsed.props).toEqual({});
  });

  it("rejects names outside the dictionary", () => {
    expect(productEventSchema.safeParse({ ...validEvent, name: "page_ping" }).success).toBe(false);
  });

  it("rejects unknown fields on the event", () => {
    expect(productEventSchema.safeParse({ ...validEvent, email: "a@b.c" }).success).toBe(false);
  });

  it("rejects nested props and oversized props", () => {
    expect(productEventSchema.safeParse({ ...validEvent, props: { nested: { a: 1 } } }).success).toBe(false);
    const oversized = { blob: "x".repeat(EVENT_PROPS_MAX_BYTES) };
    expect(productEventSchema.safeParse({ ...validEvent, props: oversized }).success).toBe(false);
  });
});

describe("eventsEnvelopeSchema", () => {
  it("accepts a valid envelope", () => {
    expect(eventsEnvelopeSchema.safeParse(validEnvelope).success).toBe(true);
  });

  it("rejects unknown top-level fields such as email", () => {
    expect(eventsEnvelopeSchema.safeParse({ ...validEnvelope, email: "a@b.c" }).success).toBe(false);
  });

  it("rejects empty and oversized batches", () => {
    expect(eventsEnvelopeSchema.safeParse({ ...validEnvelope, events: [] }).success).toBe(false);
    const events = Array.from({ length: EVENTS_BATCH_MAX + 1 }, (_, i) => ({
      ...validEvent,
      eventId: `018f6b2a-6f6e-4c60-9d7a-2f9d8f3a${String(1000 + i)}`,
    }));
    expect(eventsEnvelopeSchema.safeParse({ ...validEnvelope, events }).success).toBe(false);
  });

  it("base schema keeps invalid items but enforces envelope shape and bounds", () => {
    const mixed = { ...validEnvelope, events: [validEvent, { name: "not_in_dictionary" }] };
    expect(eventsEnvelopeBaseSchema.safeParse(mixed).success).toBe(true);
    expect(eventsEnvelopeBaseSchema.safeParse({ ...mixed, ip: "1.2.3.4" }).success).toBe(false);
  });
});
