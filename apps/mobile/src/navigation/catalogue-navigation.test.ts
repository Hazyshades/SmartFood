import { describe, expect, it } from "vitest";
import {
  clearSelection,
  closeProductDetail,
  closeScanner,
  createInitialCatalogueNavState,
  enterComparison,
  isCatalogueView,
  isComparisonView,
  isPreferencesView,
  isProductDetailView,
  isSavedView,
  isScannerView,
  isShoppingListView,
  leaveComparison,
  openProductDetail,
  openScanner,
  openTab,
  toggleSelection,
} from "./catalogue-navigation.js";

describe("catalogue navigation state", () => {
  it("starts on the catalogue screen with no selected product or comparison items", () => {
    const state = createInitialCatalogueNavState();
    expect(state).toEqual({ screen: "catalogue", selectedProductId: null, selectedProductIds: [] });
    expect(isCatalogueView(state)).toBe(true);
    expect(isProductDetailView(state)).toBe(false);
    expect(isComparisonView(state)).toBe(false);
    expect(isScannerView(state)).toBe(false);
  });

  it("opens product detail for a selected product id", () => {
    const browsing = createInitialCatalogueNavState();
    const detail = openProductDetail(browsing, "product-42");
    expect(detail).toEqual({ screen: "detail", selectedProductId: "product-42", selectedProductIds: [] });
    expect(isCatalogueView(detail)).toBe(false);
    expect(isProductDetailView(detail)).toBe(true);
  });

  it("returns to catalogue when detail is closed", () => {
    const detail = openProductDetail(createInitialCatalogueNavState(), "product-42");
    const browsing = closeProductDetail(detail);
    expect(browsing).toEqual({ screen: "catalogue", selectedProductId: null, selectedProductIds: [] });
    expect(isCatalogueView(browsing)).toBe(true);
    expect(isProductDetailView(browsing)).toBe(false);
  });

  it("keeps selected products when entering and leaving comparison", () => {
    const selected = toggleSelection(toggleSelection(createInitialCatalogueNavState(), "one"), "two");
    const comparison = enterComparison(selected);
    expect(comparison).toMatchObject({ screen: "compare", selectedProductIds: ["one", "two"] });
    expect(isComparisonView(comparison)).toBe(true);
    expect(leaveComparison(comparison)).toMatchObject({ screen: "catalogue", selectedProductIds: ["one", "two"] });
  });

  it("silently enforces the shared three-product selection ceiling and clears selection", () => {
    const selected = ["one", "two", "three", "four"].reduce(toggleSelection, createInitialCatalogueNavState());
    expect(selected.selectedProductIds).toEqual(["one", "two", "three"]);
    expect(clearSelection(selected).selectedProductIds).toEqual([]);
  });

  it("opens and closes the scanner without dropping selection", () => {
    const selected = toggleSelection(toggleSelection(createInitialCatalogueNavState(), "one"), "two");
    const scanning = openScanner(selected);
    expect(isScannerView(scanning)).toBe(true);
    expect(scanning.selectedProductIds).toEqual(["one", "two"]);
    const back = closeScanner(scanning);
    expect(isCatalogueView(back)).toBe(true);
    expect(back.selectedProductIds).toEqual(["one", "two"]);
  });

  it("switches to saved/list/preferences tabs and back to catalogue preserving selection", () => {
    const selected = toggleSelection(createInitialCatalogueNavState(), "one");
    const saved = openTab(selected, "saved");
    expect(isSavedView(saved)).toBe(true);
    expect(saved.selectedProductIds).toEqual(["one"]);
    const list = openTab(saved, "list");
    expect(isShoppingListView(list)).toBe(true);
    expect(list.selectedProductIds).toEqual(["one"]);
    const prefs = openTab(list, "preferences");
    expect(isPreferencesView(prefs)).toBe(true);
    const back = openTab(prefs, "catalogue");
    expect(isCatalogueView(back)).toBe(true);
    expect(back.selectedProductIds).toEqual(["one"]);
  });
});
