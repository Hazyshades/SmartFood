import type { KeyValueStore } from "./local-store.js";
import { createLocalStore, type LocalStore } from "./local-store.js";

/**
 * In-memory `KeyValueStore` used by unit tests, Storybook, and web preview.
 * Exposed alongside a ready-to-use `LocalStore` so callers do not repeat the
 * wrap boilerplate.
 */
export function createInMemoryKeyValueStore(): KeyValueStore {
  const map = new Map<string, string>();
  return {
    async getItem(key) {
      return map.has(key) ? map.get(key) ?? null : null;
    },
    async setItem(key, value) {
      map.set(key, value);
    },
    async removeItem(key) {
      map.delete(key);
    },
    async clear() {
      map.clear();
    },
  };
}

export function createInMemoryLocalStore(): LocalStore {
  return createLocalStore(createInMemoryKeyValueStore());
}
