import { describe, expect, it } from "vitest";
import { EMPTY_SAVED_LIST, isSaved, removeSaved, toggleSaved } from "./model.js";

const productA = { productId: "p1", savedAt: "2026-08-01T00:00:00Z", cardSnapshot: null };
const productB = { productId: "p2", savedAt: "2026-08-01T01:00:00Z", cardSnapshot: null };

describe("saved products model", () => {
  it("empty list is not saved for any product", () => {
    expect(isSaved(EMPTY_SAVED_LIST, "p1")).toBe(false);
  });

  it("first toggle saves and second toggle unsaves", () => {
    const first = toggleSaved(EMPTY_SAVED_LIST, productA);
    expect(first.action).toBe("save");
    expect(first.list.items).toHaveLength(1);
    expect(isSaved(first.list, "p1")).toBe(true);

    const second = toggleSaved(first.list, productA);
    expect(second.action).toBe("unsave");
    expect(isSaved(second.list, "p1")).toBe(false);
  });

  it("saving preserves prior items in insertion order (newest first)", () => {
    const withA = toggleSaved(EMPTY_SAVED_LIST, productA).list;
    const withBoth = toggleSaved(withA, productB).list;
    expect(withBoth.items.map((item) => item.productId)).toEqual(["p2", "p1"]);
  });

  it("removeSaved drops the requested product without affecting others", () => {
    const withA = toggleSaved(EMPTY_SAVED_LIST, productA).list;
    const withBoth = toggleSaved(withA, productB).list;
    const withoutA = removeSaved(withBoth, "p1");
    expect(withoutA.items.map((item) => item.productId)).toEqual(["p2"]);
  });
});
