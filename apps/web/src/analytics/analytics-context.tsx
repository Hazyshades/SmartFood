import { createContext, useContext, useEffect, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { createAnalyticsClient, defaultRandomUUID, resolveInstallId } from "@smartfood/shared";
import type { AnalyticsClient } from "@smartfood/shared";
import { API_URL } from "../api/client.js";
import { createInstallStorage } from "./install-storage.js";
import { createNoopAnalytics } from "./noop-analytics.js";
import { createStaleGuard } from "./stale-guard.js";
import type { StaleGuard } from "./stale-guard.js";

export interface AnalyticsContextValue {
  track: AnalyticsClient["track"];
  staleGuard: StaleGuard;
}

export const AnalyticsContext = createContext<AnalyticsContextValue | null>(null);

const noopAnalytics = createNoopAnalytics();

export function AnalyticsProvider({ children }: { children: ReactNode }) {
  const clientRef = useRef<AnalyticsClient | null>(null);
  const staleGuardRef = useRef<StaleGuard | null>(null);
  const sessionStartedRef = useRef(false);

  // With no API configured there is no endpoint to post events to, and a
  // relative URL would resolve against the page origin and 404 on every event.
  if (clientRef.current === null && API_URL !== null) {
    const installId = resolveInstallId({ storage: createInstallStorage() });
    clientRef.current = createAnalyticsClient({
      baseUrl: API_URL,
      client: "web",
      installId,
      sessionId: defaultRandomUUID(),
      appVersion: "0.1.0",
      onFailure(error) {
        console.warn("[analytics]", error.message);
      },
    });
  }
  if (staleGuardRef.current === null) staleGuardRef.current = createStaleGuard();

  const analytics = clientRef.current ?? noopAnalytics;

  const value = useMemo<AnalyticsContextValue>(
    () => ({ track: analytics.track, staleGuard: staleGuardRef.current! }),
    [analytics],
  );

  useEffect(() => {
    if (!sessionStartedRef.current) {
      value.track("session_started");
      sessionStartedRef.current = true;
    }

    return () => {
      void clientRef.current?.shutdown();
    };
  }, [value]);

  return <AnalyticsContext.Provider value={value}>{children}</AnalyticsContext.Provider>;
}

export function useAnalytics(): AnalyticsContextValue {
  const context = useContext(AnalyticsContext);
  if (context === null) {
    throw new Error("useAnalytics must be used within AnalyticsProvider");
  }
  return context;
}
