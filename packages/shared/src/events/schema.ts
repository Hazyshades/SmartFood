import { z } from "zod";

/**
 * v1 dictionary of beta funnel events. Closed enum on purpose: adding an event
 * name is a PR to this file, which keeps web/mobile/API names aligned (#18, #19, #20).
 */
export const productEventNames = [
  "session_started",
  "search_performed",
  "product_opened",
  "comparison_viewed",
  "stale_data_shown",
  "store_link_clicked",
  "api_error",
  // R4 barcode scanning (#19)
  "barcode_scan_started",
  "barcode_lookup_completed",
  "barcode_scan_denied",
  // R4 local preferences and lists (#20)
  "saved_toggled",
  "shopping_list_item_added",
  "shopping_list_item_checked",
  "preferences_updated",
] as const;
export type ProductEventName = (typeof productEventNames)[number];

export const eventClients = ["web", "mobile"] as const;
export type EventClient = (typeof eventClients)[number];

export const EVENTS_BATCH_MAX = 50;
export const EVENT_PROPS_MAX_BYTES = 2048;

/** Flat scalar props only; no nested objects, no PII fields by construction. */
const eventPropsSchema = z
  .record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]))
  .refine((props) => JSON.stringify(props).length <= EVENT_PROPS_MAX_BYTES, {
    message: `props must serialize to <= ${EVENT_PROPS_MAX_BYTES} bytes`,
  });

export const productEventSchema = z.strictObject({
  /** Client-generated UUID v4; storage enforces uniqueness for idempotency. */
  eventId: z.uuid(),
  name: z.enum(productEventNames),
  occurredAt: z.iso.datetime(),
  props: eventPropsSchema.default({}),
});
export type ProductEvent = z.infer<typeof productEventSchema>;

const envelopeShape = {
  /** Anonymous UUID generated on first launch; never derived from identity. */
  installId: z.uuid(),
  sessionId: z.uuid().nullish(),
  client: z.enum(eventClients),
  appVersion: z.string().max(32).nullish(),
} as const;

/**
 * Full envelope: what clients build and validate before sending.
 * Strict object: unknown top-level fields (and thus any PII) are rejected.
 */
export const eventsEnvelopeSchema = z.strictObject({
  ...envelopeShape,
  events: z.array(productEventSchema).min(1).max(EVENTS_BATCH_MAX),
});
export type EventsEnvelope = z.infer<typeof eventsEnvelopeSchema>;

/**
 * Server-side envelope: items stay unknown so the API can reject invalid
 * events individually without failing the whole batch.
 */
export const eventsEnvelopeBaseSchema = z.strictObject({
  ...envelopeShape,
  events: z.array(z.unknown()).min(1).max(EVENTS_BATCH_MAX),
});
export type EventsEnvelopeBase = z.infer<typeof eventsEnvelopeBaseSchema>;

export const eventsAckSchema = z.strictObject({
  accepted: z.number().int().nonnegative(),
  duplicates: z.number().int().nonnegative(),
  rejected: z.number().int().nonnegative(),
});
export type EventsAckDto = z.infer<typeof eventsAckSchema>;
