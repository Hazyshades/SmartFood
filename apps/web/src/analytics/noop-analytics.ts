import type { AnalyticsClient } from "@smartfood/shared";

/**
 * Stand-in for a deployment with no API: events have nowhere to go, and
 * pretending otherwise would post to the page origin on every interaction.
 * Kept module-level because it holds no state.
 */
export function createNoopAnalytics(): Pick<AnalyticsClient, "track"> {
  return {
    track() {
      // Intentionally silent: the snapshot build has no ingestion endpoint.
    },
  };
}
