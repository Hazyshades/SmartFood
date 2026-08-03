import { toggleComparisonSelection } from "@smartfood/shared";

export type CatalogueScreen = "catalogue" | "detail" | "compare";

export interface CatalogueNavState {
  screen: CatalogueScreen;
  selectedProductId: string | null;
  selectedProductIds: string[];
}

export function createInitialCatalogueNavState(): CatalogueNavState {
  return {
    screen: "catalogue",
    selectedProductId: null,
    selectedProductIds: [],
  };
}

export function openProductDetail(state: CatalogueNavState, productId: string): CatalogueNavState {
  return {
    ...state,
    screen: "detail",
    selectedProductId: productId,
  };
}

export function closeProductDetail(state: CatalogueNavState = createInitialCatalogueNavState()): CatalogueNavState {
  return {
    ...state,
    screen: "catalogue",
    selectedProductId: null,
  };
}

export function enterComparison(state: CatalogueNavState): CatalogueNavState {
  return {
    ...state,
    screen: "compare",
    selectedProductId: null,
  };
}

export function leaveComparison(state: CatalogueNavState): CatalogueNavState {
  return {
    ...state,
    screen: "catalogue",
    selectedProductId: null,
  };
}

export function toggleSelection(state: CatalogueNavState, productId: string): CatalogueNavState {
  return {
    ...state,
    selectedProductIds: toggleComparisonSelection(state.selectedProductIds, productId),
  };
}

export function clearSelection(state: CatalogueNavState): CatalogueNavState {
  return {
    ...state,
    selectedProductIds: [],
  };
}

export function isCatalogueView(state: CatalogueNavState): boolean {
  return state.screen === "catalogue";
}

export function isProductDetailView(state: CatalogueNavState): boolean {
  return state.screen === "detail" && state.selectedProductId !== null;
}

export function isComparisonView(state: CatalogueNavState): boolean {
  return state.screen === "compare";
}
