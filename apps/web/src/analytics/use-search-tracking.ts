import { useEffect, useMemo } from "react";
import { useAnalytics } from "./use-analytics.js";
import { createSearchTracker } from "./search-tracker.js";

export function useSearchTracking(query: string, hasFilters: boolean) {
  const { track } = useAnalytics();
  const tracker = useMemo(() => createSearchTracker({ track, delay: 300 }), [track]);

  useEffect(() => {
    tracker.notify(query, hasFilters);
    return () => tracker.cancel();
  }, [hasFilters, query, tracker]);
}
