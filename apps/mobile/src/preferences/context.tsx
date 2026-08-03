import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useAnalytics } from "../analytics/index.js";
import { useLocalStore } from "../local-store/index.js";
import {
  analyticsPropsFor,
  createDefaultPreferences,
  preferencesSchema,
  PREFERENCES_KEY,
  type Preferences,
  type PreferencesUpdatePayload,
} from "./model.js";

interface PreferencesContextValue {
  preferences: Preferences;
  ready: boolean;
  save(update: PreferencesUpdatePayload): void;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const store = useLocalStore();
  const { analytics } = useAnalytics();
  const [preferences, setPreferences] = useState<Preferences>(() => createDefaultPreferences(new Date().toISOString()));
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const stored = await store.read(PREFERENCES_KEY, preferencesSchema);
      if (cancelled) return;
      if (stored) {
        setPreferences(stored);
      }
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [store]);

  const save = useCallback((update: PreferencesUpdatePayload) => {
    const next: Preferences = {
      version: 1,
      retailerCodes: update.retailerCodes,
      excludeFlags: update.excludeFlags,
      maxPricePerUnit: update.maxPricePerUnit,
      updatedAt: new Date().toISOString(),
    };
    setPreferences(next);
    analytics.track("preferences_updated", analyticsPropsFor(update));
    void store.write(PREFERENCES_KEY, next, preferencesSchema);
  }, [analytics, store]);

  const value = useMemo<PreferencesContextValue>(() => ({ preferences, ready, save }), [preferences, ready, save]);
  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesContextValue {
  const context = useContext(PreferencesContext);
  if (context === null) {
    throw new Error("usePreferences must be used within PreferencesProvider");
  }
  return context;
}
