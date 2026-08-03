import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { canOpenComparison, toggleComparisonSelection } from "@smartfood/shared";

export interface ComparisonSelectionContextValue {
  selection: string[];
  toggle(productId: string): void;
  clear(): void;
  isSelected(productId: string): boolean;
  canOpen: boolean;
}

const ComparisonSelectionContext = createContext<ComparisonSelectionContextValue | null>(null);

/** Shared comparison selection reducer, exposed for unit coverage without React. */
export function reduceComparisonSelection(current: readonly string[], productId: string): string[] {
  return toggleComparisonSelection(current, productId);
}


/** Returns whether the current shared selection meets the compare minimum. */
export function canOpenSelection(selection: readonly string[]): boolean {
  return canOpenComparison(selection);
}

/** Keyboard activation keys for the custom checkbox control. */
export function isComparisonToggleKey(key: string): boolean {
  return key === "Enter" || key === " ";
}
export function ComparisonSelectionProvider({ children }: { children: ReactNode }) {
  const [selection, setSelection] = useState<string[]>([]);
  const toggle = useCallback((productId: string) => {
    setSelection((current) => reduceComparisonSelection(current, productId));
  }, []);
  const clear = useCallback(() => setSelection([]), []);
  const isSelected = useCallback((productId: string) => selection.includes(productId), [selection]);
  const canOpen = canOpenSelection(selection);
  const value = useMemo(
    () => ({ selection, toggle, clear, isSelected, canOpen }),
    [canOpen, clear, isSelected, selection, toggle],
  );

  return <ComparisonSelectionContext.Provider value={value}>{children}</ComparisonSelectionContext.Provider>;
}

export function useComparisonSelection(): ComparisonSelectionContextValue {
  const selection = useContext(ComparisonSelectionContext);
  if (selection === null) throw new Error("useComparisonSelection must be used within ComparisonSelectionProvider");
  return selection;
}
