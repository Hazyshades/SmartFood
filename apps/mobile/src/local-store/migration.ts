import type { LocalStore } from "./local-store.js";

/**
 * Placeholder for the future opt-in sync boundary (roadmap R5+). Fixing the
 * shape now keeps callers from inventing their own ad-hoc export format.
 * Implementation is intentionally absent: any invocation throws until an
 * explicit auth/sync flow lands.
 */
export interface LocalSnapshot {
  schemaVersion: 1;
  savedProducts: unknown;
  shoppingList: unknown;
  preferences: unknown;
}

/** Reserved for R5+; see `docs/roadmap.md` R5 personal-data section. */
export async function exportLocalSnapshot(_store: LocalStore): Promise<LocalSnapshot> {
  throw new Error("opt-in sync is R5+ scope — see docs/roadmap.md");
}

/** Reserved for R5+; see `docs/roadmap.md` R5 personal-data section. */
export async function importLocalSnapshot(_store: LocalStore, _snapshot: LocalSnapshot): Promise<void> {
  throw new Error("opt-in sync is R5+ scope — see docs/roadmap.md");
}
