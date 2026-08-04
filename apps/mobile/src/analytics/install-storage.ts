import { z } from "zod";
import type { InstallStorage } from "@smartfood/shared";
import type { LocalStore } from "../local-store/index.js";

const installIdSchema = z.string().uuid();

/**
 * Two-tier install-id storage. The sync `InstallStorage` contract required by
 * `@smartfood/shared` is satisfied by an in-memory cache; a background
 * `hydrate` call reads AsyncStorage once at boot and, once complete, all
 * subsequent writes go both to memory and to persistent storage.
 *
 * This lets `resolveInstallId` stay synchronous while making the id survive
 * app restarts starting from the second launch.
 */
export interface PersistentInstallStorage extends InstallStorage {
  hydrate(): Promise<void>;
}

export function createPersistentInstallStorage(store: LocalStore): PersistentInstallStorage {
  let cached: string | null = null;
  let hydrated = false;
  return {
    read() {
      return cached;
    },
    write(id) {
      cached = id;
      // Fire-and-forget: we do NOT block session start on persistence.
      void store.write("install-id", id, installIdSchema);
    },
    async hydrate() {
      if (hydrated) {
        return;
      }
      hydrated = true;
      const stored = await store.read("install-id", installIdSchema);
      if (stored && !cached) {
        cached = stored;
      }
    },
  };
}

/** In-memory fallback (also the previous R3 behavior). */
export function createEphemeralInstallStorage(): InstallStorage {
  let id: string | null = null;
  return {
    read() {
      return id;
    },
    write(next) {
      id = next;
    },
  };
}
