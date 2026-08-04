import type { KeyValueStore } from "./local-store.js";
import { createLocalStore, type LocalStore } from "./local-store.js";

/**
 * Resolves `@react-native-async-storage/async-storage` at runtime.
 *
 * Dynamic-import exception (see `ts-no-dynamic-import`): AsyncStorage is a
 * platform-specific native module that does not exist in Node (unit tests,
 * seed CLIs, web preview). A static import would fail those environments at
 * bundle time even though they never call this function.
 */
async function loadAsyncStorage(): Promise<KeyValueStore> {
  try {
    const mod: unknown = await import("@react-native-async-storage/async-storage");
    if (mod !== null && typeof mod === "object" && "default" in mod) {
      const candidate: unknown = mod.default;
      if (isKeyValueStoreLike(candidate)) {
        return candidate;
      }
    }
    throw new Error("AsyncStorage module did not expose a KeyValueStore-compatible default export");
  } catch (error) {
    throw new Error(
      "Missing @react-native-async-storage/async-storage — run 'npx expo install @react-native-async-storage/async-storage' to enable local persistence.",
      { cause: error instanceof Error ? error : undefined },
    );
  }
}

function isKeyValueStoreLike(value: unknown): value is KeyValueStore {
  if (value === null || typeof value !== "object") {
    return false;
  }
  if (!("getItem" in value) || !("setItem" in value) || !("removeItem" in value) || !("clear" in value)) {
    return false;
  }
  return typeof value.getItem === "function"
    && typeof value.setItem === "function"
    && typeof value.removeItem === "function"
    && typeof value.clear === "function";
}

/**
 * `KeyValueStore` backed by AsyncStorage; each method resolves the native
 * module on first use and reuses the resolved instance thereafter.
 */
export function createAsyncStorageKeyValueStore(): KeyValueStore {
  let backing: KeyValueStore | null = null;
  const resolve = async (): Promise<KeyValueStore> => {
    if (backing === null) {
      backing = await loadAsyncStorage();
    }
    return backing;
  };
  return {
    async getItem(key) {
      return (await resolve()).getItem(key);
    },
    async setItem(key, value) {
      await (await resolve()).setItem(key, value);
    },
    async removeItem(key) {
      await (await resolve()).removeItem(key);
    },
    async clear() {
      await (await resolve()).clear();
    },
  };
}

export function createAsyncStorageLocalStore(): LocalStore {
  return createLocalStore(createAsyncStorageKeyValueStore());
}
