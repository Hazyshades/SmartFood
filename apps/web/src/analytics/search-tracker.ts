import type { AnalyticsClient } from "@smartfood/shared";

export interface SearchTracker {
  notify(query: string, hasFilters: boolean): void;
  flush(): void;
  cancel(): void;
}

export interface SearchTrackerOptions {
  track: AnalyticsClient["track"];
  delay: number;
}

/** Batches rapid search-input edits into one dictionary event. */
export function createSearchTracker({ track, delay }: SearchTrackerOptions): SearchTracker {
  let pending: { query: string; hasFilters: boolean } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function flush() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (pending === null) return;

    const { query, hasFilters } = pending;
    pending = null;
    const qLength = query.trim().length;
    if (qLength > 0) track("search_performed", { qLength, hasFilters });
  }

  return {
    notify(query, hasFilters) {
      pending = { query, hasFilters };
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(flush, delay);
    },
    flush,
    cancel() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      pending = null;
    },
  };
}
