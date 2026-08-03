import type { InstallStorage } from "@smartfood/shared";

const INSTALL_ID_KEY = "smartfood.install_id";

/** Persists the anonymous install id where browser storage is available. */
export function createInstallStorage(): InstallStorage {
  let memoryId: string | null = null;
  let useMemory = typeof window === "undefined";

  return {
    read() {
      if (useMemory) return memoryId;
      try {
        return window.localStorage.getItem(INSTALL_ID_KEY);
      } catch {
        useMemory = true;
        return memoryId;
      }
    },
    write(id) {
      memoryId = id;
      if (useMemory) return;
      try {
        window.localStorage.setItem(INSTALL_ID_KEY, id);
      } catch {
        useMemory = true;
      }
    },
  };
}
