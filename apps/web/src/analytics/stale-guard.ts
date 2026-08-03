export interface StaleGuard {
  shouldEmit(screen: string): boolean;
}

/** Session-local de-duplication for stale-data banners. */
export function createStaleGuard(): StaleGuard {
  const seenScreens = new Set<string>();

  return {
    shouldEmit(screen) {
      if (seenScreens.has(screen)) return false;
      seenScreens.add(screen);
      return true;
    },
  };
}
