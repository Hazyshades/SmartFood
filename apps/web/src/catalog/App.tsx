import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDownUp, Barcode, Search, ShieldCheck, SlidersHorizontal, X } from "lucide-react";
import type {
  CityDto,
  IngredientFlagKey,
  ProductCardDto,
  ProductDetailDto,
  ProductSort,
  RetailerCode,
  RetailerDto,
} from "@smartfood/shared";
import { api, buildCatalogueQuery, type FiltersResponse } from "../api/index.js";
import { ActiveFilters, FilterPanel, FilterSheet, toggle, type ActiveFilter, type FilterPanelProps } from "../filters/index.js";
import { ProductDrawer } from "../product-detail/index.js";
import { Chip, sortLabel } from "../shared-ui/index.js";
import { EmptyState } from "./EmptyState.js";
import { ErrorState } from "./ErrorState.js";
import { ProductCard } from "./ProductCard.js";
import { SkeletonGrid } from "./SkeletonGrid.js";

export function App({ embedded = false }: { embedded?: boolean }) {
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
  const [products, setProducts] = useState<ProductCardDto[]>([]);
  const [total, setTotal] = useState(0);
  const [detail, setDetail] = useState<ProductDetailDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    Promise.all([api<CityDto[]>("/cities"), api<FiltersResponse>("/filters")])
      .then(([cityList, filterList]) => {
        setCities(cityList);
        setFilters(filterList);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  useEffect(() => {
    api<RetailerDto[]>(`/retailers?cityId=${encodeURIComponent(cityId)}`)
      .then(setRetailers)
      .catch((err: Error) => setError(err.message));
  }, [cityId]);

  const selectedCity = cities.find((city) => city.id === cityId);
  const selectedPresetDto = filters.presets.find((preset) => preset.slug === selectedPreset);
  const strictFiltersActive = Boolean(selectedPreset || excludeFlags.length || minProtein > 0);

  const queryString = useMemo(
    () =>
      buildCatalogueQuery({
        cityId,
        pageSize: 48,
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
    api<{ items: ProductCardDto[]; total: number }>(`/products?${queryString}`)
      .then((response) => {
        setProducts(response.items);
        setTotal(response.total);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [queryString]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const openDetail = async (id: string) => {
    setError(null);
    setDetail(await api<ProductDetailDto>(`/products/${id}`));
  };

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
  };

  return (
    <main className={`app-shell ${embedded ? "embedded-app" : ""}`}>
      <aside className="sidebar">
        <FilterPanel {...panelProps} showBrand showSearch />
      </aside>

      <header className="mobile-header">
        <div className="mobile-title-row">
          <div>
            <h1>SmartFood</h1>
            <p>{total.toLocaleString("ru-RU")} продуктов</p>
          </div>
          <button className="icon-button" type="button" aria-label="Сканер штрихкода">
            <Barcode size={20} />
          </button>
        </div>
        <label className="search-box">
          <Search size={18} />
          <input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Название, бренд, состав" />
          {q ? (
            <button type="button" onClick={() => setQ("")} aria-label="Очистить поиск">
              <X size={16} />
            </button>
          ) : null}
        </label>
        <div className="mobile-filter-line">
          <button className="mobile-filter-button" type="button" onClick={() => setFiltersOpen(true)}>
            <SlidersHorizontal size={18} />
            Фильтры
          </button>
          <span>{selectedCity?.name ?? "Город"}</span>
        </div>
        <ActiveFilters filters={activeFilters} />
      </header>

      <section className="catalog">
        <div className="catalog-toolbar">
          <div>
            <h2>Каталог продуктов</h2>
            <p>{loading ? "Обновляю результаты" : `${total.toLocaleString("ru-RU")} товаров в выдаче`}</p>
          </div>
          <div className="sort-row" aria-label="Сортировка">
            <ArrowDownUp size={18} />
            {(["relevance", "protein_desc", "price_asc", "name_asc"] as ProductSort[]).map((option) => (
              <Chip key={option} label={sortLabel(option)} selected={sort === option} onClick={() => setSort(option)} compact />
            ))}
          </div>
        </div>

        <div className="desktop-active-filters">
          <ActiveFilters filters={activeFilters} />
        </div>

        {strictFiltersActive ? (
          <div className="strict-note">
            <ShieldCheck size={18} />
            <span>Строгий отбор: товары с неизвестным составом или нутриентами не проходят активные health-фильтры.</span>
          </div>
        ) : null}

        {error ? <ErrorState message={error} onRetry={loadProducts} /> : null}

        {loading && products.length === 0 ? (
          <SkeletonGrid />
        ) : products.length > 0 ? (
          <div className="product-grid" aria-busy={loading}>
            {products.map((product) => (
              <ProductCard key={product.id} product={product} onOpen={() => openDetail(product.id)} />
            ))}
          </div>
        ) : !loading && !error ? (
          <EmptyState strict={strictFiltersActive} />
        ) : null}
      </section>

      {filtersOpen ? (
        <FilterSheet onClose={() => setFiltersOpen(false)}>
          <FilterPanel {...panelProps} />
        </FilterSheet>
      ) : null}

      {detail ? <ProductDrawer product={detail} onClose={() => setDetail(null)} /> : null}
    </main>
  );
}
