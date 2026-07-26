import { Inject, Injectable } from "@nestjs/common";
import {
  productEventSchema,
  type EventsAckDto,
  type EventsEnvelopeBase,
  type ProductEvent,
} from "@smartfood/shared";
import { PrismaService } from "../prisma/prisma.service.js";

@Injectable()
export class EventsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /**
   * At-least-once ingestion: clients retry batches, so `eventId` uniqueness
   * (unique index + skipDuplicates) makes re-delivery a no-op. Invalid items
   * are rejected individually without failing the batch.
   */
  async ingest(envelope: EventsEnvelopeBase): Promise<EventsAckDto> {
    const valid: ProductEvent[] = [];
    let rejected = 0;
    for (const item of envelope.events) {
      const parsed = productEventSchema.safeParse(item);
      if (parsed.success) {
        valid.push(parsed.data);
      } else {
        rejected += 1;
      }
    }
    if (valid.length === 0) {
      return { accepted: 0, duplicates: 0, rejected };
    }

    // Explicit column mapping is the no-PII guarantee: nothing outside this
    // whitelist (in particular no request IP) can reach the events table.
    const result = await this.prisma.productEvent.createMany({
      data: valid.map((event) => ({
        eventId: event.eventId,
        installId: envelope.installId,
        sessionId: envelope.sessionId ?? null,
        client: envelope.client,
        appVersion: envelope.appVersion ?? null,
        name: event.name,
        occurredAt: new Date(event.occurredAt),
        props: event.props,
      })),
      skipDuplicates: true,
    });

    return { accepted: result.count, duplicates: valid.length - result.count, rejected };
  }
}
