import { useEffect, useRef } from "react";
import { useAnalytics } from "./analytics-context.js";
import type { AnalyticsClient } from "@smartfood/shared";

export interface SearchTracker {
  update(qLength: number, hasFilters: boolean): void;
  dispose(): void;
}

export interface CreateSearchTrackerOptions {
  track: AnalyticsClient["track"];
  delay?: number;
}

export function createSearchTracker({ track, delay = 300 }: CreateSearchTrackerOptions): SearchTracker {
  let timer: ReturnType<typeof setTimeout> | undefined;

  return {
    update(qLength, hasFilters) {
      clearTimeout(timer);
      timer = undefined;
      if (qLength > 0) {
        timer = setTimeout(() => {
          track("search_performed", { qLength, hasFilters });
          timer = undefined;
        }, delay);
      }
    },
    dispose() {
      clearTimeout(timer);
      timer = undefined;
    },
  };
}

export function useSearchTracking(q: string, hasFilters: boolean): void {
  const { analytics } = useAnalytics();
  const trackerRef = useRef<SearchTracker | null>(null);
  if (trackerRef.current === null) {
    trackerRef.current = createSearchTracker({ track: analytics.track });
  }
  const tracker = trackerRef.current;

  useEffect(() => {
    tracker.update(q.length, hasFilters);
  }, [hasFilters, q, tracker]);

  useEffect(() => () => tracker.dispose(), [tracker]);
}
