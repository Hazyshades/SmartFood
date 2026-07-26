import { BadRequestException, Body, Controller, HttpCode, Inject, Post } from "@nestjs/common";
import { eventsEnvelopeBaseSchema, type EventsAckDto } from "@smartfood/shared";
import { EventsService } from "./events.service.js";

@Controller("events")
export class EventsController {
  constructor(@Inject(EventsService) private readonly events: EventsService) {}

  @Post()
  @HttpCode(202)
  async ingest(@Body() body: unknown): Promise<EventsAckDto> {
    const envelope = eventsEnvelopeBaseSchema.safeParse(body);
    if (!envelope.success) {
      throw new BadRequestException("Invalid events envelope");
    }
    return this.events.ingest(envelope.data);
  }
}
