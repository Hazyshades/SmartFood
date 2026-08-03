import { createContext, useEffect, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { createAnalyticsClient, defaultRandomUUID, resolveInstallId } from "@smartfood/shared";
import type { AnalyticsClient } from "@smartfood/shared";
import { API_URL } from "../api/client.js";
import { createInstallStorage } from "./install-storage.js";
import { createStaleGuard, type StaleGuard } from "./stale-guard.js";

export interface AnalyticsContextValue {
  track: AnalyticsClient["track"];
  staleGuard: StaleGuard;
}

export const AnalyticsContext = createContext<AnalyticsContextValue | null>(null);

export function AnalyticsProvider({ children }: { children: ReactNode }) {
  const clientRef = useRef<AnalyticsClient | null>(null);
  const staleGuardRef = useRef<StaleGuard | null>(null);
  const sessionStartedRef = useRef(false);

  if (clientRef.current === null) {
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

  const value = useMemo<AnalyticsContextValue>(
    () => ({ track: clientRef.current!.track, staleGuard: staleGuardRef.current! }),
    [],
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
