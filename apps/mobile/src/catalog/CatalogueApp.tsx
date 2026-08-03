import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  Text,
  View,
} from "react-native";
import { Barcode } from "lucide-react-native";
import type {
  CityDto,
  IngredientFlagKey,
  ProductCardDto,
  ProductDetailDto,
  ProductSort,
  RetailerCode,
  RetailerDto,
} from "@smartfood/shared";
import { useAnalytics, createStaleGuard, useSearchTracking } from "../analytics/index.js";
import { buildCatalogueQuery } from "../api/index.js";
import type { FiltersResponse } from "../api/index.js";
import { BarcodeScannerScreen } from "../barcode/index.js";
import { ComparisonBar, ComparisonScreen } from "../comparison/index.js";
import { FilterControls } from "../filters/index.js";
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
} from "../navigation/index.js";
import { PreferencesScreen, usePreferences } from "../preferences/index.js";
import { ProductDetail } from "../product-detail/index.js";
import { SavedScreen, useSaved } from "../saved/index.js";
import { BottomTabBar, styles, type BottomTab } from "../shared-ui/index.js";
import { ShoppingListScreen, useShoppingList } from "../shopping-list/index.js";
import { ProductCard } from "./ProductCard.js";

export function CatalogueApp() {
  const { analytics, catalogue } = useAnalytics();
  const { preferences, ready: preferencesReady } = usePreferences();
  const { list: savedList } = useSaved();
  const { uncheckedCount } = useShoppingList();
  const [staleGuard] = useState(createStaleGuard);
  const [cities, setCities] = useState<CityDto[]>([]);
  const [retailers, setRetailers] = useState<RetailerDto[]>([]);
  const [filters, setFilters] = useState<FiltersResponse>({ flags: [], presets: [] });
  const [cityId, setCityId] = useState("moscow");
  const [selectedRetailers, setSelectedRetailers] = useState<RetailerCode[]>([]);
  const [selectedPreset, setSelectedPreset] = useState<string>("no-palm-oil");
  const [excludeFlags, setExcludeFlags] = useState<IngredientFlagKey[]>([]);
  const [minProtein, setMinProtein] = useState(0);
  const [sort, setSort] = useState<ProductSort>("relevance");
  const [q, setQ] = useState("");
  const [products, setProducts] = useState<ProductCardDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<ProductDetailDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nav, setNav] = useState(createInitialCatalogueNavState);
  const [preferencesSeeded, setPreferencesSeeded] = useState(false);

  // Seed filters from persisted preferences once, on first hydration.
  useEffect(() => {
    if (!preferencesReady || preferencesSeeded) {
      return;
    }
    if (preferences.retailerCodes.length > 0) {
      setSelectedRetailers(preferences.retailerCodes);
    }
    if (preferences.excludeFlags.length > 0) {
      setExcludeFlags(preferences.excludeFlags);
    }
    setPreferencesSeeded(true);
  }, [preferencesReady, preferencesSeeded, preferences.retailerCodes, preferences.excludeFlags]);

  const hasFilters = selectedRetailers.length > 0
    || selectedPreset.length > 0
    || excludeFlags.length > 0
    || minProtein > 0
    || sort !== "relevance";
  const staleVisible = products.some((product) => product.bestOffer?.freshness === "stale");
  const comparisonProducts = nav.selectedProductIds
    .map((id) => products.find((product) => product.id === id))
    .filter((product): product is ProductCardDto => product !== undefined);

  useSearchTracking(q, hasFilters);

  useEffect(() => {
    Promise.all([catalogue.cities(), catalogue.filters()])
      .then(([cityList, filterList]) => {
        setCities(cityList);
        setFilters(filterList);
      })
      .catch((requestError: Error) => setError(requestError.message));
  }, [catalogue]);

  useEffect(() => {
    catalogue.retailers(cityId)
      .then(setRetailers)
      .catch((requestError: Error) => setError(requestError.message));
  }, [catalogue, cityId]);

  const queryString = useMemo(
    () => buildCatalogueQuery({
      cityId,
      pageSize: 40,
      q,
      dietPreset: selectedPreset || undefined,
      minProteinPer100g: minProtein,
      sort,
      retailers: selectedRetailers,
      excludeFlags,
    }),
    [cityId, excludeFlags, minProtein, q, selectedPreset, selectedRetailers, sort],
  );

  const loadProducts = useCallback(() => {
    setLoading(true);
    setError(null);
    catalogue.products(queryString)
      .then((response) => {
        setProducts(response.items);
        setTotal(response.total);
      })
      .catch((requestError: Error) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, [catalogue, queryString]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    if (staleVisible && staleGuard.shouldEmit("catalogue")) {
      analytics.track("stale_data_shown", { screen: "catalogue" });
    }
  }, [analytics, staleGuard, staleVisible]);

  async function openDetail(id: string) {
    setError(null);
    setNav((current) => openProductDetail(current, id));
    analytics.track("product_opened", { productId: id, source: "list" });
    try {
      setDetail(await catalogue.product(id));
    } catch (requestError) {
      setNav((current) => closeProductDetail(current));
      setError(requestError instanceof Error ? requestError.message : "Не удалось загрузить продукт");
    }
  }

  function closeDetail() {
    setNav((current) => closeProductDetail(current));
    setDetail(null);
  }

  const activeTab: BottomTab = isSavedView(nav)
    ? "saved"
    : isShoppingListView(nav)
      ? "list"
      : isPreferencesView(nav)
        ? "preferences"
        : "catalogue";

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.header}>
        <View>
          <Text style={styles.appName}>SmartFood</Text>
          <Text style={styles.subtle}>{tabHeaderSubtitle(activeTab, total)}</Text>
        </View>
        <Pressable
          style={styles.iconButton}
          accessibilityLabel="Открыть сканер штрихкода"
          onPress={() => setNav((current) => openScanner(current))}
        >
          <Barcode size={22} color="#1d2633" />
        </Pressable>
      </View>

      {activeTab === "catalogue" ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
          <FilterControls
            q={q}
            setQ={setQ}
            cities={cities}
            cityId={cityId}
            setCityId={setCityId}
            retailers={retailers}
            selectedRetailers={selectedRetailers}
            setSelectedRetailers={setSelectedRetailers}
            filters={filters}
            selectedPreset={selectedPreset}
            setSelectedPreset={setSelectedPreset}
            excludeFlags={excludeFlags}
            setExcludeFlags={setExcludeFlags}
            minProtein={minProtein}
            setMinProtein={setMinProtein}
            sort={sort}
            setSort={setSort}
          />

          {staleVisible ? (
            <View style={styles.staleBanner}>
              <Text style={styles.staleBannerText}>Часть цен может быть неактуальна — проверьте дату предложения.</Text>
            </View>
          ) : null}
          {error ? (
            <View style={styles.errorPanel}>
              <Text style={styles.error}>{error}</Text>
              <Pressable accessibilityLabel="Повторить загрузку" onPress={loadProducts} style={styles.retryButton}>
                <Text style={styles.retryButtonText}>Повторить</Text>
              </Pressable>
            </View>
          ) : null}
          {loading ? <ActivityIndicator style={styles.loader} color="#25734d" /> : null}
          {!loading && !error && products.length === 0 ? (
            <Text style={styles.subtle}>
              {q.length > 0 || hasFilters ? "Ничего не найдено с текущими фильтрами." : "Каталог пока пуст."}
            </Text>
          ) : null}

          <View style={styles.productsList}>
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                selectedProductIds={nav.selectedProductIds}
                onPress={() => void openDetail(product.id)}
                onToggleSelection={(productId) => setNav((current) => toggleSelection(current, productId))}
              />
            ))}
          </View>
        </ScrollView>
      ) : null}

      {activeTab === "saved" ? <SavedScreen onOpenProduct={(id) => void openDetail(id)} /> : null}
      {activeTab === "list" ? <ShoppingListScreen /> : null}
      {activeTab === "preferences" ? <PreferencesScreen /> : null}

      {nav.selectedProductIds.length > 0 && isCatalogueView(nav) ? (
        <ComparisonBar
          selectedProductIds={nav.selectedProductIds}
          onCompare={() => setNav((current) => enterComparison(current))}
          onClear={() => setNav((current) => clearSelection(current))}
        />
      ) : null}

      <BottomTabBar
        active={activeTab}
        onSelect={(tab) => setNav((current) => openTab(current, tab))}
        savedCount={savedList.items.length}
        uncheckedCount={uncheckedCount}
      />

      {isProductDetailView(nav) && detail ? <ProductDetail product={detail} onClose={closeDetail} /> : null}
      {isComparisonView(nav) ? (
        <ComparisonScreen products={comparisonProducts} onClose={() => setNav((current) => leaveComparison(current))} />
      ) : null}
      {isScannerView(nav) ? (
        <BarcodeScannerScreen
          onClose={() => setNav((current) => closeScanner(current))}
          onOpenLocalProduct={(productId) => {
            setNav((current) => closeScanner(current));
            void openDetail(productId);
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

function tabHeaderSubtitle(tab: BottomTab, total: number): string {
  if (tab === "saved") return "Сохранённые";
  if (tab === "list") return "Список покупок";
  if (tab === "preferences") return "Настройки";
  return `${total} продуктов`;
}
