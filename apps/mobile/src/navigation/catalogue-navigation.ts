import { toggleComparisonSelection } from "@smartfood/shared";

export type CatalogueScreen = "catalogue" | "detail" | "compare" | "scan" | "saved" | "list" | "preferences";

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

export function openScanner(state: CatalogueNavState): CatalogueNavState {
  return {
    ...state,
    screen: "scan",
    selectedProductId: null,
  };
}

export function closeScanner(state: CatalogueNavState): CatalogueNavState {
  return {
    ...state,
    screen: "catalogue",
    selectedProductId: null,
  };
}

export function openTab(state: CatalogueNavState, tab: "catalogue" | "saved" | "list" | "preferences"): CatalogueNavState {
  return {
    ...state,
    screen: tab,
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

export function isScannerView(state: CatalogueNavState): boolean {
  return state.screen === "scan";
}

export function isSavedView(state: CatalogueNavState): boolean {
  return state.screen === "saved";
}

export function isShoppingListView(state: CatalogueNavState): boolean {
  return state.screen === "list";
}

export function isPreferencesView(state: CatalogueNavState): boolean {
  return state.screen === "preferences";
}
