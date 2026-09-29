import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownUp, Moon, RefreshCw, Search, ShieldCheck, SlidersHorizontal, Sun, X } from "lucide-react";
import type {
  CityDto,
  IngredientFlagKey,
  ProductCardDto,
  ProductDetailDto,
  ProductSort,
  RetailerCode,
  RetailerDto,
} from "@smartfood/shared";
import { createCatalogueApi } from "../api/client.js";
import { buildCatalogueQuery } from "../api/index.js";
import type { FiltersResponse } from "../api/index.js";
import { useAnalytics, useSearchTracking, useStaleShownOnce } from "../analytics/index.js";
import { ComparisonBar, ComparisonDrawer, ComparisonSelectionProvider, useComparisonSelection } from "../comparison/index.js";
import { ActiveFilters, FilterPanel, FilterSheet, toggle } from "../filters/index.js";
import type { ActiveFilter, FilterPanelProps } from "../filters/index.js";
import { ProductDrawer } from "../product-detail/index.js";
import { Chip, sortLabel } from "../shared-ui/index.js";
import { EmptyState } from "./EmptyState.js";
import { ErrorState } from "./ErrorState.js";
import { ProductCard } from "./ProductCard.js";
import { SkeletonGrid } from "./SkeletonGrid.js";
import { createRequestGuard, SEARCH_DEBOUNCE_MS, useDebouncedValue } from "./request-guard.js";

type Theme = "light" | "dark";

function getInitialTheme(): Theme {
  if (typeof window === "undefined") return "light";
  try {
    const stored = window.localStorage.getItem("smartfood-theme");
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    // The system preference remains a safe fallback when storage is unavailable.
  }
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function ThemeToggle({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  const nextTheme = theme === "dark" ? "светлую" : "тёмную";
  return (
    <button
      className="theme-toggle"
      type="button"
      aria-label={`Переключить на ${nextTheme} тему`}
      aria-pressed={theme === "dark"}
      title={`Переключить на ${nextTheme} тему`}
      onClick={onToggle}
    >
      {theme === "dark" ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
    </button>
  );
}

export function App({ embedded = false }: { embedded?: boolean }) {
  return (
    <ComparisonSelectionProvider>
      <CatalogueApp embedded={embedded} />
    </ComparisonSelectionProvider>
  );
}

function StaleBanner({ onRefresh }: { onRefresh: () => void }) {
  useStaleShownOnce("catalogue");

  return (
    <div className="stale-banner" role="status">
      <div>
        <strong>Часть цен могла устареть</strong>
        <p>Проверьте время последнего наблюдения перед покупкой.</p>
      </div>
      <button type="button" onClick={onRefresh} aria-label="Обновить цены">
        <RefreshCw size={16} />
        Обновить
      </button>
    </div>
  );
}

function CatalogueApp({ embedded }: { embedded: boolean }) {
  const { track } = useAnalytics();
  const api = useMemo(() => createCatalogueApi(track), [track]);
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const { selection, canOpen } = useComparisonSelection();
  const [cities, setCities] = useState<CityDto[]>([]);
  const [retailers, setRetailers] = useState<RetailerDto[]>([]);
  const [filters, setFilters] = useState<FiltersResponse>({ flags: [], presets: [] });
  const [cityId, setCityId] = useState("moscow");
  const [selectedRetailers, setSelectedRetailers] = useState<RetailerCode[]>([]);
  const [selectedPreset, setSelectedPreset] = useState("");
  const [excludeFlags, setExcludeFlags] = useState<IngredientFlagKey[]>([]);
  const [minProtein, setMinProtein] = useState(0);
  const [sort, setSort] = useState<ProductSort>("relevance");
  const [q, setQ] = useState("");
  // The input stays live; only the term that drives the query is delayed.
  const debouncedQ = useDebouncedValue(q, SEARCH_DEBOUNCE_MS);
  const [products, setProducts] = useState<ProductCardDto[]>([]);
  const [total, setTotal] = useState(0);
  const [detail, setDetail] = useState<ProductDetailDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const listGuard = useRef(createRequestGuard());
  const detailGuard = useRef(createRequestGuard());

  const selectedCity = cities.find((city) => city.id === cityId);
  const selectedPresetDto = filters.presets.find((preset) => preset.slug === selectedPreset);
  const strictFiltersActive = Boolean(selectedPreset || excludeFlags.length || minProtein > 0);
  const hasFilters = Boolean(selectedRetailers.length || strictFiltersActive);
  useSearchTracking(q, hasFilters);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem("smartfood-theme", theme);
    } catch {
      // Theme still applies for this session when storage is unavailable.
    }
  }, [theme]);

  useEffect(() => {
    Promise.all([api.cities(), api.filters()])
      .then(([cityList, filterList]) => {
        setCities(cityList);
        setFilters(filterList);
      })
      .catch((err: Error) => setError(err.message));
  }, [api]);

  useEffect(() => {
    api.retailers(cityId)
      .then(setRetailers)
      .catch((err: Error) => setError(err.message));
  }, [api, cityId]);

  const queryString = useMemo(
    () =>
      buildCatalogueQuery({
        cityId,
        pageSize: 48,
        q: debouncedQ,
        dietPreset: selectedPreset || undefined,
        minProteinPer100g: minProtein,
        sort,
        retailers: selectedRetailers,
        excludeFlags,
      }),
    [cityId, debouncedQ, excludeFlags, minProtein, selectedPreset, selectedRetailers, sort],
  );

  const loadProducts = useCallback(() => {
    const token = listGuard.current.next();
    setLoading(true);
    setError(null);
    api.products(queryString)
      .then((response) => {
        if (!listGuard.current.isCurrent(token)) return;
        setProducts(response.items);
        setTotal(response.total);
      })
      .catch((err: Error) => {
        if (listGuard.current.isCurrent(token)) setError(err.message);
      })
      .finally(() => {
        if (listGuard.current.isCurrent(token)) setLoading(false);
      });
  }, [api, queryString]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const openDetail = useCallback((id: string, source: "list" | "compare") => {
    track("product_opened", { productId: id, source });
    setError(null);
    const token = detailGuard.current.next();
    api.product(id)
      .then((loaded) => {
        if (detailGuard.current.isCurrent(token)) setDetail(loaded);
      })
      .catch((err: Error) => {
        if (detailGuard.current.isCurrent(token)) setError(err.message);
      });
  }, [api, track]);

  const activeFilters = useMemo<ActiveFilter[]>(() => {
    const chips: ActiveFilter[] = [];
    if (selectedCity) chips.push({ id: `city-${selectedCity.id}`, label: selectedCity.name, tone: "solid" });
    if (q.trim()) chips.push({ id: "search", label: `Поиск: ${q.trim()}`, onRemove: () => setQ("") });
    selectedRetailers.forEach((retailerCode) => {
      const retailer = retailers.find((item) => item.code === retailerCode);
      chips.push({
        id: `retailer-${retailerCode}`,
        label: retailer?.name ?? retailerCode,
        onRemove: () => toggle(selectedRetailers, retailerCode, setSelectedRetailers),
      });
    });
    if (selectedPresetDto) {
      chips.push({ id: `preset-${selectedPresetDto.slug}`, label: selectedPresetDto.name, onRemove: () => setSelectedPreset("") });
    }
    excludeFlags.forEach((flagKey) => {
      const flag = filters.flags.find((item) => item.key === flagKey);
      chips.push({
        id: `exclude-${flagKey}`,
        label: `Без: ${flag?.label ?? flagKey}`,
        onRemove: () => toggle(excludeFlags, flagKey, setExcludeFlags),
      });
    });
    if (minProtein > 0) chips.push({ id: "protein", label: `Белок от ${minProtein} г`, onRemove: () => setMinProtein(0) });
    return chips;
  }, [cityId, excludeFlags, filters.flags, minProtein, q, retailers, selectedCity, selectedPresetDto, selectedRetailers]);

  const panelProps: FilterPanelProps = {
    cities,
    retailers,
    filters,
    cityId,
    selectedRetailers,
    selectedPreset,
    excludeFlags,
    minProtein,
    q,
    total,
    setCityId,
    setSelectedRetailers,
    setSelectedPreset,
    setExcludeFlags,
    setMinProtein,
    setQ,
    themeControl: <ThemeToggle theme={theme} onToggle={() => setTheme((current) => (current === "dark" ? "light" : "dark"))} />,
  };
  const staleVisible = products.some((product) => product.bestOffer?.freshness === "stale");
  const comparisonProducts = useMemo(() => {
    const productsById = new Map(products.map((product) => [product.id, product]));
    return selection.flatMap((id) => {
      const product = productsById.get(id);
      return product === undefined ? [] : [product];
    });
  }, [products, selection]);

  const openComparison = useCallback(() => {
    if (!canOpen || comparisonOpen) return;
    setComparisonOpen(true);
    track("comparison_viewed", { itemCount: selection.length });
  }, [canOpen, comparisonOpen, selection.length, track]);

  return (
    <>
      <a className="skip-link" href="#catalog">
        Перейти к каталогу
      </a>
      <main className={`app-shell ${embedded ? "embedded-app" : ""}`}>
      <aside className="sidebar">
        <FilterPanel {...panelProps} showBrand showSearch />
      </aside>

      <header className="mobile-header">
        <div className="mobile-title-row">
          <div className="brand-lockup">
            <span className="brand-mark" aria-hidden="true">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 3.2c3.5 2.8 5.7 5.6 5.7 8.3a5.7 5.7 0 0 1-11.4 0c0-2.7 2.2-5.5 5.7-8.3Z" />
                <path d="M12 17.4V20.8" />
              </svg>
            </span>
            <div>
              <h1>SmartFood</h1>
              <p>{total.toLocaleString("ru-RU")} продуктов</p>
            </div>
          </div>
          <ThemeToggle theme={theme} onToggle={() => setTheme((current) => (current === "dark" ? "light" : "dark"))} />
        </div>
        <label className="search-box">
          <Search size={18} />
          <input aria-label="Поиск по каталогу" value={q} onChange={(event) => setQ(event.target.value)} placeholder="Название, бренд, состав" />
          {q ? (
            <button type="button" onClick={() => setQ("")} aria-label="Очистить поиск">
              <X size={16} />
            </button>
          ) : null}
        </label>
        <div className="mobile-filter-line">
          <button className="mobile-filter-button" type="button" onClick={() => setFiltersOpen(true)} aria-label="Открыть фильтры">
            <SlidersHorizontal size={18} />
            Фильтры
          </button>
          <span>{selectedCity?.name ?? "Город"}</span>
        </div>
        <ActiveFilters filters={activeFilters} />
      </header>

      <section className="catalog" id="catalog">
        <div className="catalog-toolbar">
          <div>
            <h2>Каталог продуктов</h2>
            <p aria-live="polite">
              {loading ? "Обновляю результаты" : `${total.toLocaleString("ru-RU")} товаров в выдаче`}
            </p>
          </div>
          <div className="sort-row" aria-label="Сортировка">
            <ArrowDownUp size={18} />
            {(["relevance", "protein_desc", "price_asc", "name_asc"] as ProductSort[]).map((option) => (
              <Chip key={option} label={sortLabel(option)} selected={sort === option} onClick={() => setSort(option)} compact />
            ))}
          </div>
        </div>

        {staleVisible ? <StaleBanner onRefresh={loadProducts} /> : null}
        <div className="desktop-active-filters">
          <ActiveFilters filters={activeFilters} />
        </div>

        {strictFiltersActive ? (
          <div className="strict-note">
            <ShieldCheck size={18} />
            <span>Строгий отбор: товары с неизвестным составом или нутриентами не проходят активные фильтры состава.</span>
          </div>
        ) : null}

        {error ? <ErrorState message={error} onRetry={loadProducts} /> : null}

        {loading && products.length === 0 ? (
          <SkeletonGrid />
        ) : products.length > 0 ? (
          <div className="product-grid" aria-busy={loading}>
            {products.map((product) => (
              <ProductCard key={product.id} product={product} onOpen={() => openDetail(product.id, "list")} />
            ))}
          </div>
        ) : !loading && !error ? (
          <EmptyState variant={strictFiltersActive ? "strict" : q.trim() ? "query" : "no-data"} />
        ) : null}
      </section>

      {selection.length > 0 ? <ComparisonBar onCompare={openComparison} /> : null}

      {filtersOpen ? (
        <FilterSheet onClose={() => setFiltersOpen(false)}>
          <FilterPanel {...panelProps} />
        </FilterSheet>
      ) : null}

      {detail ? <ProductDrawer product={detail} onClose={() => setDetail(null)} /> : null}
      {comparisonOpen ? (
        <ComparisonDrawer
          products={comparisonProducts}
          onClose={() => setComparisonOpen(false)}
          onOpenProduct={(productId) => openDetail(productId, "compare")}
        />
      ) : null}
      </main>
    </>
  );
}
