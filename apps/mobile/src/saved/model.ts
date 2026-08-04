import { z } from "zod";

/**
 * We keep `cardSnapshot` opaque on the schema side because the DTO evolves
 * (nutrition confidence, offer freshness, flag keys). Screens either render
 * a name if present or fall back to the productId; anything richer is a bonus.
 */
export const savedProductSchema = z.object({
  productId: z.string(),
  savedAt: z.string(),
  cardSnapshot: z.unknown().nullable(),
});

export const savedListSchema = z.object({
  version: z.literal(1),
  items: z.array(savedProductSchema),
});

export type SavedProduct = z.infer<typeof savedProductSchema>;
export type SavedList = z.infer<typeof savedListSchema>;

export const SAVED_LIST_KEY = "saved:products";

export const EMPTY_SAVED_LIST: SavedList = { version: 1, items: [] };

export function isSaved(list: SavedList, productId: string): boolean {
  return list.items.some((item) => item.productId === productId);
}

export function toggleSaved(list: SavedList, product: SavedProduct): { list: SavedList; action: "save" | "unsave" } {
  if (isSaved(list, product.productId)) {
    return {
      list: { version: 1, items: list.items.filter((item) => item.productId !== product.productId) },
      action: "unsave",
    };
  }
  return {
    list: { version: 1, items: [product, ...list.items] },
    action: "save",
  };
}

export function removeSaved(list: SavedList, productId: string): SavedList {
  return { version: 1, items: list.items.filter((item) => item.productId !== productId) };
}
