import { afterEach, describe, expect, it, vi } from "vitest";
import type { AnalyticsClient } from "@smartfood/shared";
import { createSearchTracker } from "./search-tracker.js";

afterEach(() => vi.useRealTimers());

describe("createSearchTracker", () => {
  it("emits one event after the final edit in a 300 ms pause", () => {
    vi.useFakeTimers();
    const events: Array<{ name: string; props: Record<string, unknown> | undefined }> = [];
    const track: AnalyticsClient["track"] = (name, props) => events.push({ name, props });
    const tracker = createSearchTracker({ track, delay: 300 });

    tracker.notify("мо", false);
    vi.advanceTimersByTime(200);
    tracker.notify("молоко", true);
    vi.advanceTimersByTime(299);
    expect(events).toEqual([]);

    vi.advanceTimersByTime(1);
    expect(events).toEqual([{ name: "search_performed", props: { qLength: 6, hasFilters: true } }]);
  });

  it("does not emit an event for an empty query", () => {
    vi.useFakeTimers();
    const track = vi.fn<AnalyticsClient["track"]>();
    const tracker = createSearchTracker({ track, delay: 300 });

    tracker.notify("   ", false);
    vi.advanceTimersByTime(300);

    expect(track).not.toHaveBeenCalled();
  });
});
