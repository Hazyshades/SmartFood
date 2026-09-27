import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  createAnalyticsClient,
  defaultRandomUUID,
  resolveInstallId,
} from "@smartfood/shared";
import type { AnalyticsClient } from "@smartfood/shared";
import { API_URL, api } from "../api/index.js";
import type { MobileCatalogueApi } from "../api/index.js";
import { useLocalStore } from "../local-store/index.js";
import { createPersistentInstallStorage, type PersistentInstallStorage } from "./install-storage.js";
import { wrapCatalogueClient } from "./wrap-catalogue-client.js";

export interface AnalyticsContextValue {
  analytics: AnalyticsClient;
  catalogue: MobileCatalogueApi;
}

const AnalyticsContext = createContext<AnalyticsContextValue | null>(null);

export function AnalyticsProvider({ children }: { children: ReactNode }) {
  const store = useLocalStore();
  const storageRef = useRef<PersistentInstallStorage | null>(null);
  if (storageRef.current === null) {
    storageRef.current = createPersistentInstallStorage(store);
  }
  const storage = storageRef.current;
  const [client, setClient] = useState<AnalyticsClient | null>(null);

  useEffect(() => {
    let cancelled = false;
    let created: AnalyticsClient | null = null;
    // The client captures the install id at construction and cannot be
    // corrected afterwards, so it must not exist until hydration has decided
    // which id wins. Reading AsyncStorage is local and fast.
    void (async () => {
      await storage.hydrate();
      if (cancelled) {
        return;
      }
      created = createAnalyticsClient({
        baseUrl: API_URL,
        client: "mobile",
        installId: resolveInstallId({ storage }),
        sessionId: defaultRandomUUID(),
        onFailure: (error) => console.warn("[analytics]", error.message),
      });
      created.track("session_started");
      setClient(created);
    })();
    return () => {
      cancelled = true;
      void created?.shutdown();
    };
  }, [storage]);

  const catalogue = useMemo(
    () => (client === null ? null : wrapCatalogueClient({ client: api, track: client.track })),
    [client],
  );
  const value = useMemo<AnalyticsContextValue | null>(
    () => (client === null || catalogue === null ? null : { analytics: client, catalogue }),
    [client, catalogue],
  );

  if (value === null) {
    return null;
  }
  return <AnalyticsContext.Provider value={value}>{children}</AnalyticsContext.Provider>;
}

export function useAnalytics(): AnalyticsContextValue {
  const context = useContext(AnalyticsContext);
  if (context === null) {
    throw new Error("useAnalytics must be used within AnalyticsProvider");
  }
  return context;
}
