export type CatalogueScreen = "catalogue" | "detail";

export interface CatalogueNavState {
  screen: CatalogueScreen;
  selectedProductId: string | null;
}

export function createInitialCatalogueNavState(): CatalogueNavState {
  return {
    screen: "catalogue",
    selectedProductId: null,
  };
}

export function openProductDetail(_state: CatalogueNavState, productId: string): CatalogueNavState {
  return {
    screen: "detail",
    selectedProductId: productId,
  };
}

export function closeProductDetail(_state: CatalogueNavState = createInitialCatalogueNavState()): CatalogueNavState {
  return {
    screen: "catalogue",
    selectedProductId: null,
  };
}

export function isCatalogueView(state: CatalogueNavState): boolean {
  return state.screen === "catalogue";
}

export function isProductDetailView(state: CatalogueNavState): boolean {
  return state.screen === "detail" && state.selectedProductId !== null;
}
