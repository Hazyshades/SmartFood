import { useContext, useEffect } from "react";
import { AnalyticsContext } from "./analytics-context.js";

export function useAnalytics() {
  const analytics = useContext(AnalyticsContext);
  if (analytics === null) throw new Error("useAnalytics must be used within AnalyticsProvider");
  return { track: analytics.track };
}

export function useStaleShownOnce(screen: string) {
  const analytics = useContext(AnalyticsContext);
  if (analytics === null) throw new Error("useStaleShownOnce must be used within AnalyticsProvider");

  useEffect(() => {
    if (analytics.staleGuard.shouldEmit(screen)) {
      analytics.track("stale_data_shown", { screen });
    }
  }, [analytics, screen]);
}
