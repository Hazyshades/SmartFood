import type { ZodType } from "zod";

/**
 * Storage-agnostic key/value adapter used by every local-first feature
 * (installId, saved products, shopping list, preferences). Read paths return
 * `null` for missing OR corrupted values so a screen never crashes on bad
 * persisted data — the caller renders its empty state and the next write
 * overwrites the entry cleanly.
 */
export interface LocalStore {
  read<T>(key: string, schema: ZodType<T>): Promise<T | null>;
  write<T>(key: string, value: T, schema: ZodType<T>): Promise<void>;
  remove(key: string): Promise<void>;
  clear(): Promise<void>;
}

/**
 * Underlying string KV that a `LocalStore` wraps. Both `@react-native-async-storage/async-storage`
 * and our in-memory test adapter match this contract.
 */
export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  clear(): Promise<void>;
}

const KEY_PREFIX = "smartfood:v1:";

export function scopedKey(name: string): string {
  return name.startsWith(KEY_PREFIX) ? name : `${KEY_PREFIX}${name}`;
}

/**
 * Creates a `LocalStore` on top of any `KeyValueStore`. Serializes writes per
 * key with a promise chain so a rapid save + toggle-check on the same list
 * cannot lose the second update.
 */
export function createLocalStore(backing: KeyValueStore): LocalStore {
  const writeChain = new Map<string, Promise<void>>();

  function enqueueWrite(key: string, task: () => Promise<void>): Promise<void> {
    const previous = writeChain.get(key) ?? Promise.resolve();
    const next = previous.then(task, task);
    writeChain.set(
      key,
      next.finally(() => {
        if (writeChain.get(key) === next) {
          writeChain.delete(key);
        }
      }),
    );
    return next;
  }

  return {
    async read(key, schema) {
      const fullKey = scopedKey(key);
      const raw = await backing.getItem(fullKey);
      if (raw === null) {
        return null;
      }
      try {
        const parsed = JSON.parse(raw) as unknown;
        const validated = schema.safeParse(parsed);
        return validated.success ? validated.data : null;
      } catch {
        return null;
      }
    },
    async write(key, value, schema) {
      const validated = schema.safeParse(value);
      if (!validated.success) {
        throw new Error(`LocalStore.write: value for ${key} did not match schema`);
      }
      const fullKey = scopedKey(key);
      const serialized = JSON.stringify(validated.data);
      await enqueueWrite(fullKey, () => backing.setItem(fullKey, serialized));
    },
    async remove(key) {
      const fullKey = scopedKey(key);
      await enqueueWrite(fullKey, () => backing.removeItem(fullKey));
    },
    async clear() {
      await backing.clear();
      writeChain.clear();
    },
  };
}
