import { afterEach, describe, expect, it, vi } from "vitest";
import { createSearchTracker } from "./use-search-tracking.js";

describe("createSearchTracker", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("emits only the final non-empty query after 300 ms of silence", () => {
    vi.useFakeTimers();
    const track = vi.fn();
    const tracker = createSearchTracker({ track });

    tracker.update(1, false);
    vi.advanceTimersByTime(200);
    tracker.update(3, true);
    vi.advanceTimersByTime(299);
    expect(track).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(track).toHaveBeenCalledOnce();
    expect(track).toHaveBeenCalledWith("search_performed", { qLength: 3, hasFilters: true });
  });

  it("does not emit empty input and cancels pending input", () => {
    vi.useFakeTimers();
    const track = vi.fn();
    const tracker = createSearchTracker({ track });

    tracker.update(2, false);
    tracker.update(0, false);
    vi.advanceTimersByTime(300);

    expect(track).not.toHaveBeenCalled();
  });
});
