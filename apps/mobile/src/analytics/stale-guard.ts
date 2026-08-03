export interface StaleGuard {
  shouldEmit(screen: string): boolean;
}

export function createStaleGuard(): StaleGuard {
  const seen: Record<string, true> = {};
  return {
    shouldEmit(screen) {
      if (seen[screen]) {
        return false;
      }
      seen[screen] = true;
      return true;
    },
  };
}
