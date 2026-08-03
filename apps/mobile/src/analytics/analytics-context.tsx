import { createContext, useContext, useEffect, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import {
  createAnalyticsClient,
  defaultRandomUUID,
  resolveInstallId,
} from "@smartfood/shared";
import type { AnalyticsClient } from "@smartfood/shared";
import { API_URL, api } from "../api/index.js";
import type { MobileCatalogueApi } from "../api/index.js";
import { installStorage } from "./install-storage.js";
import { wrapCatalogueClient } from "./wrap-catalogue-client.js";

export interface AnalyticsContextValue {
  analytics: AnalyticsClient;
  catalogue: MobileCatalogueApi;
}

const AnalyticsContext = createContext<AnalyticsContextValue | null>(null);

export function AnalyticsProvider({ children }: { children: ReactNode }) {
  const clientRef = useRef<AnalyticsClient | null>(null);
  const sessionStartedRef = useRef(false);

  if (clientRef.current === null) {
    clientRef.current = createAnalyticsClient({
      baseUrl: API_URL,
      client: "mobile",
      installId: resolveInstallId({ storage: installStorage }),
      sessionId: defaultRandomUUID(),
      onFailure: (error) => console.warn("[analytics]", error.message),
    });
  }

  const analytics = clientRef.current;
  const catalogue = useMemo(
    () => wrapCatalogueClient({ client: api, track: analytics.track }),
    [analytics],
  );
  const value = useMemo(() => ({ analytics, catalogue }), [analytics, catalogue]);

  useEffect(() => {
    if (!sessionStartedRef.current) {
      analytics.track("session_started");
      sessionStartedRef.current = true;
    }
    return () => {
      void analytics.shutdown();
    };
  }, [analytics]);

  return <AnalyticsContext.Provider value={value}>{children}</AnalyticsContext.Provider>;
}

export function useAnalytics(): AnalyticsContextValue {
  const context = useContext(AnalyticsContext);
  if (context === null) {
    throw new Error("useAnalytics must be used within AnalyticsProvider");
  }
  return context;
}
