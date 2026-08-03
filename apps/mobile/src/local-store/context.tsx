import { createContext, useContext, useMemo } from "react";
import type { ReactNode } from "react";
import type { LocalStore } from "./local-store.js";
import { createAsyncStorageLocalStore } from "./async-storage.js";

const LocalStoreContext = createContext<LocalStore | null>(null);

export interface LocalStoreProviderProps {
  children: ReactNode;
  /** Injectable for tests + web preview. Defaults to AsyncStorage on device. */
  store?: LocalStore;
}

export function LocalStoreProvider({ children, store }: LocalStoreProviderProps) {
  const resolved = useMemo(() => store ?? createAsyncStorageLocalStore(), [store]);
  return <LocalStoreContext.Provider value={resolved}>{children}</LocalStoreContext.Provider>;
}

export function useLocalStore(): LocalStore {
  const store = useContext(LocalStoreContext);
  if (store === null) {
    throw new Error("useLocalStore must be used within a LocalStoreProvider");
  }
  return store;
}
