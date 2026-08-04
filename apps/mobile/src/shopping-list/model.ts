import { z } from "zod";

export const shoppingListItemSchema = z.object({
  id: z.string(),
  productId: z.string().nullable(),
  title: z.string(),
  note: z.string().optional(),
  checked: z.boolean(),
  addedAt: z.string(),
  checkedAt: z.string().nullable().optional(),
});

export const shoppingListSchema = z.object({
  version: z.literal(1),
  items: z.array(shoppingListItemSchema),
});

export type ShoppingListItem = z.infer<typeof shoppingListItemSchema>;
export type ShoppingList = z.infer<typeof shoppingListSchema>;

export const SHOPPING_LIST_KEY = "list:items";
export const EMPTY_SHOPPING_LIST: ShoppingList = { version: 1, items: [] };

export function addItem(list: ShoppingList, item: ShoppingListItem): ShoppingList {
  return { version: 1, items: [item, ...list.items] };
}

export function removeItem(list: ShoppingList, id: string): ShoppingList {
  return { version: 1, items: list.items.filter((entry) => entry.id !== id) };
}

export function toggleChecked(list: ShoppingList, id: string, now: string): {
  list: ShoppingList;
  checked: boolean;
} {
  let observed = false;
  const items = list.items.map((entry) => {
    if (entry.id !== id) {
      return entry;
    }
    const nextChecked = !entry.checked;
    observed = nextChecked;
    return { ...entry, checked: nextChecked, checkedAt: nextChecked ? now : null };
  });
  return { list: { version: 1, items }, checked: observed };
}

export function clearChecked(list: ShoppingList): ShoppingList {
  return { version: 1, items: list.items.filter((entry) => !entry.checked) };
}

export function markAllChecked(list: ShoppingList, now: string): ShoppingList {
  return {
    version: 1,
    items: list.items.map((entry) => ({ ...entry, checked: true, checkedAt: now })),
  };
}

export function countUnchecked(list: ShoppingList): number {
  return list.items.reduce((total, entry) => (entry.checked ? total : total + 1), 0);
}
