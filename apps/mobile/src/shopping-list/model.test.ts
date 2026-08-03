import { describe, expect, it } from "vitest";
import {
  addItem,
  clearChecked,
  countUnchecked,
  EMPTY_SHOPPING_LIST,
  markAllChecked,
  removeItem,
  toggleChecked,
} from "./model.js";

const now = "2026-08-04T00:00:00Z";

function makeItem(id: string, overrides: Partial<{ productId: string | null; title: string; checked: boolean }> = {}) {
  return {
    id,
    productId: overrides.productId ?? null,
    title: overrides.title ?? `item-${id}`,
    checked: overrides.checked ?? false,
    addedAt: now,
    checkedAt: null,
  };
}

describe("shopping list model", () => {
  it("addItem inserts at the top", () => {
    const list = addItem(addItem(EMPTY_SHOPPING_LIST, makeItem("1")), makeItem("2"));
    expect(list.items.map((item) => item.id)).toEqual(["2", "1"]);
  });

  it("removeItem is idempotent", () => {
    const list = addItem(EMPTY_SHOPPING_LIST, makeItem("1"));
    const dropped = removeItem(list, "1");
    expect(dropped.items).toHaveLength(0);
    expect(removeItem(dropped, "1").items).toHaveLength(0);
  });

  it("toggleChecked flips state and stamps checkedAt", () => {
    const list = addItem(EMPTY_SHOPPING_LIST, makeItem("1"));
    const first = toggleChecked(list, "1", now);
    expect(first.checked).toBe(true);
    expect(first.list.items[0]?.checkedAt).toBe(now);
    const second = toggleChecked(first.list, "1", now);
    expect(second.checked).toBe(false);
    expect(second.list.items[0]?.checkedAt).toBeNull();
  });

  it("countUnchecked counts only unchecked entries", () => {
    const list = addItem(addItem(EMPTY_SHOPPING_LIST, makeItem("1", { checked: true })), makeItem("2"));
    expect(countUnchecked(list)).toBe(1);
  });

  it("clearChecked drops checked entries and preserves the rest", () => {
    const list = addItem(addItem(EMPTY_SHOPPING_LIST, makeItem("1", { checked: true })), makeItem("2"));
    const cleared = clearChecked(list);
    expect(cleared.items.map((item) => item.id)).toEqual(["2"]);
  });

  it("markAllChecked stamps every entry", () => {
    const list = addItem(addItem(EMPTY_SHOPPING_LIST, makeItem("1")), makeItem("2"));
    const marked = markAllChecked(list, now);
    expect(marked.items.every((item) => item.checked)).toBe(true);
    expect(marked.items.every((item) => item.checkedAt === now)).toBe(true);
  });
});
