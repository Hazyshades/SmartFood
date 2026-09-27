import { useEffect, useState } from "react";

export const SEARCH_DEBOUNCE_MS = 250;

export interface RequestGuard {
  /** Starts a request and returns the token that identifies it. */
  next(): number;
  /** True only for the most recently started request. */
  isCurrent(token: number): boolean;
}

/**
 * Catalogue queries resolve out of order, so a slow early response must not
 * overwrite a newer one. Each request takes a token; its result is applied
 * only while that token is still the newest.
 */
export function createRequestGuard(): RequestGuard {
  let current = 0;
  return {
    next() {
      current += 1;
      return current;
    },
    isCurrent(token) {
      return token === current;
    },
  };
}

/**
 * True when a term that changed `delayMs` ago is old enough to act on. Kept
 * separate from the hook so the timing rule can be tested without React.
 */
export function isDebounceElapsed(changedAt: number, now: number, delayMs: number): boolean {
  return now - changedAt >= delayMs;
}

/**
 * Delays a search term so typing does not fire one request per keystroke. The
 * input state stays live; only the value that drives the query waits.
 */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    if (delayMs <= 0) {
      setSettled(value);
      return;
    }
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}
