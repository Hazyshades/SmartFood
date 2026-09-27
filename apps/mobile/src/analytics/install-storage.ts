import { z } from "zod";
import type { InstallStorage } from "@smartfood/shared";
import type { LocalStore } from "../local-store/index.js";

const installIdSchema = z.string().uuid();

/**
 * Two-tier install-id storage. The sync `InstallStorage` contract required by
 * `@smartfood/shared` is satisfied by an in-memory cache; `hydrate` reads
 * AsyncStorage once at boot and is authoritative over anything cached before
 * it, because `resolveInstallId` must run synchronously and would otherwise
 * mint a fresh id and overwrite the persisted one on every launch.
 *
 * Writes issued before hydration settles are buffered and flushed after it, so
 * an early `write` cannot clobber a stored id that has not been read yet.
 */
export interface PersistentInstallStorage extends InstallStorage {
  hydrate(): Promise<void>;
}

export function createPersistentInstallStorage(store: LocalStore): PersistentInstallStorage {
  let cached: string | null = null;
  let hydrated = false;
  let pendingWrite: string | null = null;
  return {
    read() {
      return cached;
    },
    write(id) {
      cached = id;
      if (!hydrated) {
        pendingWrite = id;
        return;
      }
      void store.write("install-id", id, installIdSchema);
    },
    async hydrate() {
      if (hydrated) {
        return;
      }
      const stored = await store.read("install-id", installIdSchema);
      hydrated = true;
      // A persisted id wins: the cache may already hold an ephemeral id minted
      // by a synchronous resolveInstallId during the first render.
      if (stored) {
        cached = stored;
      } else if (pendingWrite !== null) {
        await store.write("install-id", pendingWrite, installIdSchema);
      }
      pendingWrite = null;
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
