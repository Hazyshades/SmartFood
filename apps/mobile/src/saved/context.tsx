import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useAnalytics } from "../analytics/index.js";
import { useLocalStore } from "../local-store/index.js";
import {
  EMPTY_SAVED_LIST,
  isSaved as isSavedImpl,
  removeSaved,
  savedListSchema,
  SAVED_LIST_KEY,
  toggleSaved,
  type SavedList,
  type SavedProduct,
} from "./model.js";

interface SavedContextValue {
  list: SavedList;
  isSaved(productId: string): boolean;
  toggle(product: SavedProduct): void;
  remove(productId: string): void;
  ready: boolean;
}

const SavedContext = createContext<SavedContextValue | null>(null);

export function SavedProvider({ children }: { children: ReactNode }) {
  const store = useLocalStore();
  const { analytics } = useAnalytics();
  const [list, setList] = useState<SavedList>(EMPTY_SAVED_LIST);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const stored = await store.read(SAVED_LIST_KEY, savedListSchema);
      if (cancelled) return;
      if (stored) {
        setList(stored);
      }
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [store]);

  const persist = useCallback(async (next: SavedList) => {
    setList(next);
    await store.write(SAVED_LIST_KEY, next, savedListSchema);
  }, [store]);

  const toggle = useCallback((product: SavedProduct) => {
    const { list: next, action } = toggleSaved(list, product);
    analytics.track("saved_toggled", { action });
    void persist(next);
  }, [analytics, list, persist]);

  const remove = useCallback((productId: string) => {
    void persist(removeSaved(list, productId));
  }, [list, persist]);

  const isSaved = useCallback((productId: string) => isSavedImpl(list, productId), [list]);

  const value = useMemo<SavedContextValue>(() => ({ list, isSaved, toggle, remove, ready }), [list, isSaved, toggle, remove, ready]);
  return <SavedContext.Provider value={value}>{children}</SavedContext.Provider>;
}

export function useSaved(): SavedContextValue {
  const context = useContext(SavedContext);
  if (context === null) {
    throw new Error("useSaved must be used within SavedProvider");
  }
  return context;
}
