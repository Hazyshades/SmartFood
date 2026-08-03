import { describe, expect, it } from "vitest";
import {
  clearSelection,
  closeProductDetail,
  createInitialCatalogueNavState,
  enterComparison,
  isCatalogueView,
  isComparisonView,
  isProductDetailView,
  leaveComparison,
  openProductDetail,
  toggleSelection,
} from "./catalogue-navigation.js";

describe("catalogue navigation state", () => {
  it("starts on the catalogue screen with no selected product or comparison items", () => {
    const state = createInitialCatalogueNavState();
    expect(state).toEqual({ screen: "catalogue", selectedProductId: null, selectedProductIds: [] });
    expect(isCatalogueView(state)).toBe(true);
    expect(isProductDetailView(state)).toBe(false);
    expect(isComparisonView(state)).toBe(false);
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
});
