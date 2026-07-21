import { describe, expect, it } from "vitest";
import {
  closeProductDetail,
  createInitialCatalogueNavState,
  isCatalogueView,
  isProductDetailView,
  openProductDetail,
} from "./catalogue-navigation.js";

describe("catalogue navigation state", () => {
  it("starts on the catalogue screen with no selected product", () => {
    const state = createInitialCatalogueNavState();
    expect(state).toEqual({ screen: "catalogue", selectedProductId: null });
    expect(isCatalogueView(state)).toBe(true);
    expect(isProductDetailView(state)).toBe(false);
  });

  it("opens product detail for a selected product id", () => {
    const browsing = createInitialCatalogueNavState();
    const detail = openProductDetail(browsing, "product-42");
    expect(detail).toEqual({ screen: "detail", selectedProductId: "product-42" });
    expect(isCatalogueView(detail)).toBe(false);
    expect(isProductDetailView(detail)).toBe(true);
  });

  it("returns to catalogue when detail is closed", () => {
    const detail = openProductDetail(createInitialCatalogueNavState(), "product-42");
    const browsing = closeProductDetail(detail);
    expect(browsing).toEqual({ screen: "catalogue", selectedProductId: null });
    expect(isCatalogueView(browsing)).toBe(true);
    expect(isProductDetailView(browsing)).toBe(false);
  });
});
