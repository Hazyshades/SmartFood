import { BadRequestException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import { EventsController } from "./events.controller.js";
import type { EventsService } from "./events.service.js";

const validEnvelope = {
  installId: "018f6b2a-6f6e-4c60-9d7a-2f9d8f3a1b22",
  client: "mobile",
  events: [
    {
      eventId: "018f6b2a-6f6e-4c60-9d7a-2f9d8f3a1b31",
      name: "product_opened",
      occurredAt: "2026-07-26T12:00:00.000Z",
      props: {},
    },
  ],
};

describe("EventsController", () => {
  it("delegates a valid envelope to the service", async () => {
    const ingest = vi.fn(async () => ({ accepted: 1, duplicates: 0, rejected: 0 }));
    const controller = new EventsController({ ingest } as unknown as EventsService);

    await expect(controller.ingest(validEnvelope)).resolves.toEqual({ accepted: 1, duplicates: 0, rejected: 0 });
    expect(ingest).toHaveBeenCalledOnce();
  });

  it("rejects envelopes with unknown top-level fields", async () => {
    const ingest = vi.fn();
    const controller = new EventsController({ ingest } as unknown as EventsService);

    await expect(controller.ingest({ ...validEnvelope, email: "a@b.c" })).rejects.toBeInstanceOf(BadRequestException);
    expect(ingest).not.toHaveBeenCalled();
  });

  it("rejects oversized batches without persisting anything", async () => {
    const ingest = vi.fn();
    const controller = new EventsController({ ingest } as unknown as EventsService);
    const events = Array.from({ length: 51 }, (_, i) => ({
      ...validEnvelope.events[0],
      eventId: `018f6b2a-6f6e-4c60-9d7a-2f9d8f3a${String(1000 + i)}`,
    }));

    await expect(controller.ingest({ ...validEnvelope, events })).rejects.toBeInstanceOf(BadRequestException);
    expect(ingest).not.toHaveBeenCalled();
  });
});
