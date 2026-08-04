import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useAnalytics } from "../analytics/index.js";
import { useLocalStore } from "../local-store/index.js";
import {
  addItem,
  clearChecked,
  countUnchecked,
  EMPTY_SHOPPING_LIST,
  markAllChecked,
  removeItem,
  SHOPPING_LIST_KEY,
  shoppingListSchema,
  toggleChecked,
  type ShoppingList,
  type ShoppingListItem,
} from "./model.js";

interface ShoppingListContextValue {
  list: ShoppingList;
  uncheckedCount: number;
  add(item: ShoppingListItem): void;
  remove(id: string): void;
  toggle(id: string): void;
  clearCheckedItems(): void;
  markAll(): void;
  ready: boolean;
}

const ShoppingListContext = createContext<ShoppingListContextValue | null>(null);

export function ShoppingListProvider({ children }: { children: ReactNode }) {
  const store = useLocalStore();
  const { analytics } = useAnalytics();
  const [list, setList] = useState<ShoppingList>(EMPTY_SHOPPING_LIST);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const stored = await store.read(SHOPPING_LIST_KEY, shoppingListSchema);
      if (cancelled) return;
      if (stored) {
        setList(stored);
      }
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [store]);

  const persist = useCallback(async (next: ShoppingList) => {
    setList(next);
    await store.write(SHOPPING_LIST_KEY, next, shoppingListSchema);
  }, [store]);

  const add = useCallback((item: ShoppingListItem) => {
    analytics.track("shopping_list_item_added", { hasProductId: item.productId !== null });
    void persist(addItem(list, item));
  }, [analytics, list, persist]);

  const remove = useCallback((id: string) => {
    void persist(removeItem(list, id));
  }, [list, persist]);

  const toggle = useCallback((id: string) => {
    const { list: next, checked } = toggleChecked(list, id, new Date().toISOString());
    analytics.track("shopping_list_item_checked", { checked });
    void persist(next);
  }, [analytics, list, persist]);

  const clearCheckedItems = useCallback(() => {
    void persist(clearChecked(list));
  }, [list, persist]);

  const markAll = useCallback(() => {
    void persist(markAllChecked(list, new Date().toISOString()));
  }, [list, persist]);

  const value = useMemo<ShoppingListContextValue>(() => ({
    list,
    uncheckedCount: countUnchecked(list),
    add,
    remove,
    toggle,
    clearCheckedItems,
    markAll,
    ready,
  }), [list, add, remove, toggle, clearCheckedItems, markAll, ready]);

  return <ShoppingListContext.Provider value={value}>{children}</ShoppingListContext.Provider>;
}

export function useShoppingList(): ShoppingListContextValue {
  const context = useContext(ShoppingListContext);
  if (context === null) {
    throw new Error("useShoppingList must be used within ShoppingListProvider");
  }
  return context;
}
