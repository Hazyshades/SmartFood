import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AlertCircle,
  ArrowDownUp,
  Barcode,
  Check,
  ChevronRight,
  CircleHelp,
  Filter,
  Info,
  MapPin,
  Search,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Store,
  X,
} from "lucide-react";
import type {
  CityDto,
  ConfidenceState,
  FilterPresetDto,
  IngredientFlagDto,
  IngredientFlagKey,
  NutritionDto,
  ProductCardDto,
  ProductDetailDto,
  ProductOfferDto,
  ProductSort,
  RetailerCode,
  RetailerDto,
} from "@smartfood/shared";
import "./styles.css";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

type FiltersResponse = {
  flags: Array<{ key: IngredientFlagKey; label: string }>;
  presets: FilterPresetDto[];
};

type BadgeTone = "good" | "warn" | "bad" | "neutral";

type ProductBadge = {
  label: string;
  tone: BadgeTone;
  title?: string;
};

type ActiveFilter = {
  id: string;
  label: string;
  tone?: "solid" | "soft";
  onRemove?: () => void;
};

const confidenceText: Record<ConfidenceState, string> = {
  confirmed: "подтверждено",
  likely: "вероятно",
  unknown: "нет данных",
  conflict: "конфликт",
};

const confidenceShortText: Record<ConfidenceState, string> = {
  confirmed: "Данные подтверждены",
  likely: "Данные вероятные",
  unknown: "Данных не хватает",
  conflict: "Есть конфликт",
};

function App({ embedded = false }: { embedded?: boolean }) {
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

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set("cityId", cityId);
    params.set("pageSize", "48");
    if (q.trim()) params.set("q", q.trim());
    if (selectedPreset) params.set("dietPreset", selectedPreset);
    if (minProtein > 0) params.set("minProteinPer100g", String(minProtein));
    if (sort !== "relevance") params.set("sort", sort);
    selectedRetailers.forEach((retailer) => params.append("retailers", retailer));
    excludeFlags.forEach((flag) => params.append("excludeFlags", flag));
    return params.toString();
  }, [cityId, excludeFlags, minProtein, q, selectedPreset, selectedRetailers, sort]);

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

type FilterPanelProps = {
  cities: CityDto[];
  retailers: RetailerDto[];
  filters: FiltersResponse;
  cityId: string;
  selectedRetailers: RetailerCode[];
  selectedPreset: string;
  excludeFlags: IngredientFlagKey[];
  minProtein: number;
  q: string;
  total: number;
  setCityId: (value: string) => void;
  setSelectedRetailers: (value: RetailerCode[]) => void;
  setSelectedPreset: (value: string) => void;
  setExcludeFlags: (value: IngredientFlagKey[]) => void;
  setMinProtein: (value: number) => void;
  setQ: (value: string) => void;
  showBrand?: boolean;
  showSearch?: boolean;
};

function FilterPanel({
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
  showBrand = false,
  showSearch = false,
}: FilterPanelProps) {
  return (
    <div className="filter-panel">
      {showBrand ? (
        <div className="brand-row">
          <div>
            <h1>SmartFood</h1>
            <p>{total.toLocaleString("ru-RU")} продуктов</p>
          </div>
          <button className="icon-button" type="button" aria-label="Сканер штрихкода">
            <Barcode size={20} />
          </button>
        </div>
      ) : null}

      {showSearch ? (
        <label className="search-box">
          <Search size={18} />
          <input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Название, бренд, состав" />
          {q ? (
            <button type="button" onClick={() => setQ("")} aria-label="Очистить поиск">
              <X size={16} />
            </button>
          ) : null}
        </label>
      ) : null}

      <ControlBlock icon={<MapPin size={18} />} title="Город">
        <div className="chip-grid">
          {cities.map((city) => (
            <Chip key={city.id} label={city.name} selected={city.id === cityId} onClick={() => setCityId(city.id)} />
          ))}
        </div>
      </ControlBlock>

      <ControlBlock icon={<Store size={18} />} title="Сети">
        <div className="chip-grid">
          {retailers.map((retailer) => (
            <Chip
              key={retailer.code}
              label={retailer.name}
              selected={selectedRetailers.includes(retailer.code)}
              disabled={!retailer.hasData}
              onClick={() => toggle(selectedRetailers, retailer.code, setSelectedRetailers)}
            />
          ))}
        </div>
      </ControlBlock>

      <ControlBlock icon={<Filter size={18} />} title="Пресеты">
        <div className="chip-grid">
          <Chip label="Все" selected={!selectedPreset} onClick={() => setSelectedPreset("")} />
          {filters.presets.map((preset) => (
            <Chip key={preset.slug} label={preset.name} selected={selectedPreset === preset.slug} onClick={() => setSelectedPreset(preset.slug)} />
          ))}
        </div>
      </ControlBlock>

      <ControlBlock icon={<Check size={18} />} title="Исключить">
        <div className="flag-list">
          {filters.flags.map((flag) => (
            <label key={flag.key} className="flag-toggle">
              <span>{flag.label}</span>
              <input
                type="checkbox"
                checked={excludeFlags.includes(flag.key)}
                onChange={() => toggle(excludeFlags, flag.key, setExcludeFlags)}
              />
            </label>
          ))}
        </div>
      </ControlBlock>

      <div className="protein-control">
        <div>
          <span>Белок от</span>
          <strong>{minProtein} г</strong>
        </div>
        <input type="range" min="0" max="60" step="5" value={minProtein} onChange={(event) => setMinProtein(Number(event.target.value))} />
      </div>
    </div>
  );
}

function ActiveFilters({ filters }: { filters: ActiveFilter[] }) {
  if (!filters.length) {
    return (
      <div className="active-filters">
        <span className="active-filter muted">Без активных фильтров</span>
      </div>
    );
  }

  return (
    <div className="active-filters" aria-label="Активные фильтры">
      {filters.map((filter) => (
        <span key={filter.id} className={`active-filter ${filter.tone === "solid" ? "solid" : ""}`}>
          {filter.label}
          {filter.onRemove ? (
            <button type="button" onClick={filter.onRemove} aria-label={`Убрать фильтр ${filter.label}`}>
              <X size={13} />
            </button>
          ) : null}
        </span>
      ))}
    </div>
  );
}

function ProductCard({ product, onOpen }: { product: ProductCardDto; onOpen: () => void }) {
  const badges = buildProductBadges(product);
  const confidence = summarizeConfidence(product.flags, product.nutrition);

  return (
    <article
      className="product-card"
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen();
        }
      }}
    >
      <div className="product-image">
        {product.imageUrl ? <img src={product.imageUrl} alt="" /> : <span>SF</span>}
      </div>

      <div className="product-main">
        <div className="product-title-row">
          <div>
            <h3>{product.name}</h3>
            <p>{[product.brand, product.packageText].filter(Boolean).join(" · ") || "Карточка продукта"}</p>
          </div>
          <ChevronRight className="card-arrow" size={18} />
        </div>

        <div className="offer-row">
          <span className="retailer-pill">
            <ShoppingBag size={14} />
            {product.bestOffer?.retailerName ?? "Сеть неизвестна"}
          </span>
          <strong>{formatPrice(product.bestOffer)}</strong>
        </div>

        <NutritionSummary nutrition={product.nutrition} />

        <div className="badge-row">
          {badges.length ? badges.map((badge) => <span key={badge.label} className={`product-badge ${badge.tone}`} title={badge.title}>{badge.label}</span>) : null}
        </div>

        <div className={`confidence-note ${confidence.state}`}>
          {confidence.state === "unknown" ? <CircleHelp size={15} /> : confidence.state === "conflict" ? <AlertCircle size={15} /> : <ShieldCheck size={15} />}
          <span>{confidence.label}</span>
        </div>
      </div>
    </article>
  );
}

function ProductDrawer({ product, onClose }: { product: ProductDetailDto; onClose: () => void }) {
  return (
    <div className="drawer-backdrop" role="presentation">
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={product.name}>
        <div className="drawer-header">
          <div>
            <h2>{product.name}</h2>
            <p>{[product.brand, product.packageText].filter(Boolean).join(" · ") || "Карточка продукта"}</p>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Закрыть">
            <X size={20} />
          </button>
        </div>

        <div className="drawer-hero">
          <div className="drawer-image">
            {product.imageUrl ? <img src={product.imageUrl} alt="" /> : <span>SF</span>}
          </div>
          <div className="drawer-offer-card">
            <span>Лучшая цена</span>
            <strong>{formatPrice(product.bestOffer)}</strong>
            <p>{product.bestOffer?.retailerName ?? "Сеть неизвестна"}</p>
          </div>
        </div>

        <section className="drawer-section">
          <h3>Нутриенты на 100 г</h3>
          <NutritionSummary nutrition={product.nutrition} large />
        </section>

        <section className="drawer-section">
          <h3>Состав</h3>
          <p>{product.ingredientsText ?? "Состав неизвестен"}</p>
        </section>

        <section className="drawer-section">
          <h3>Проверки</h3>
          <div className="reason-list">
            {product.flags.map((flag) => (
              <div key={flag.key} className={`reason-row ${flag.confidence}`}>
                <Info size={16} />
                <div>
                  <strong>{flag.label}</strong>
                  <p>{flag.reason}</p>
                </div>
                <span className={`confidence ${flag.confidence}`}>
                  {flag.value === true ? "есть" : flag.value === false ? "нет" : "?"} · {confidenceText[flag.confidence]}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="drawer-section">
          <h3>Предложения</h3>
          <div className="offer-list">
            {product.offers.map((offer) => (
              <div key={`${offer.retailerCode}-${offer.observedAt}-${offer.priceValue}`} className="offer-card">
                <span>{offer.retailerName}</span>
                <strong>{formatPrice(offer)}</strong>
                <p>{offer.availability}</p>
              </div>
            ))}
          </div>
        </section>
      </aside>
    </div>
  );
}

function FilterSheet({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="sheet-backdrop">
      <section className="filter-sheet" role="dialog" aria-modal="true" aria-label="Фильтры">
        <div className="sheet-header">
          <h2>Фильтры</h2>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Закрыть фильтры">
            <X size={20} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

function SkeletonGrid() {
  return (
    <div className="product-grid" aria-hidden="true">
      {Array.from({ length: 8 }).map((_, index) => (
        <article key={index} className="product-card skeleton-card">
          <div className="skeleton image" />
          <div className="product-main">
            <div className="skeleton line wide" />
            <div className="skeleton line short" />
            <div className="skeleton chips" />
            <div className="skeleton line medium" />
          </div>
        </article>
      ))}
    </div>
  );
}

function EmptyState({ strict }: { strict: boolean }) {
  return (
    <div className="empty-state">
      <AlertCircle size={28} />
      <h3>Ничего не найдено</h3>
      <p>{strict ? "Строгие фильтры скрыли товары с неизвестным составом или неподходящими нутриентами." : "Попробуйте изменить город, сеть или поисковый запрос."}</p>
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="error-state">
      <AlertCircle size={22} />
      <div>
        <strong>Не получилось обновить каталог</strong>
        <p>{message}</p>
      </div>
      <button type="button" onClick={onRetry}>
        Повторить
      </button>
    </div>
  );
}

function PhonePreview() {
  return (
    <main className="preview-page">
      <div className="phone-frame" aria-label="SmartFood mobile preview">
        <div className="phone-speaker" />
        <div className="phone-screen">
          <iframe title="SmartFood mobile" src="/?embed=1" />
        </div>
      </div>
    </main>
  );
}

function NutritionSummary({ nutrition, large = false }: { nutrition: NutritionDto | null | undefined; large?: boolean }) {
  const metrics = [
    { label: large ? "Белок" : "Б", value: nutrition?.proteinPer100g },
    { label: large ? "Жиры" : "Ж", value: nutrition?.fatPer100g },
    { label: large ? "Углеводы" : "У", value: nutrition?.carbsPer100g },
    { label: "ккал", value: nutrition?.kcalPer100g },
  ].filter((metric): metric is { label: string; value: number } => metric.value !== null && metric.value !== undefined);

  return (
    <div className={`macro-row ${large ? "large" : ""}`}>
      {metrics.length ? metrics.map((metric) => <Macro key={metric.label} label={metric.label} value={metric.value} />) : <span className="macro-empty">БЖУ не указано</span>}
    </div>
  );
}

function Macro({ label, value }: { label: string; value: number }) {
  return (
    <span className="macro">
      <small>{label}</small>
      <b>{Math.round(value * 10) / 10}</b>
    </span>
  );
}

function ControlBlock({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section className="control-block">
      <div className="control-title">
        {icon}
        <h2>{title}</h2>
      </div>
      {children}
    </section>
  );
}

function Chip({
  label,
  selected,
  disabled,
  compact,
  onClick,
}: {
  label: string;
  selected: boolean;
  disabled?: boolean;
  compact?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className={`chip ${selected ? "selected" : ""} ${compact ? "compact" : ""}`} disabled={disabled} onClick={onClick}>
      {label}
    </button>
  );
}

async function api<T>(path: string): Promise<T> {
  const response = await fetch(`${API_URL}${path}`);
  if (!response.ok) {
    throw new Error(`API ${response.status}: ${path}`);
  }
  return response.json() as Promise<T>;
}

function toggle<T>(values: T[], value: T, setValues: (next: T[]) => void) {
  setValues(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);
}

function sortLabel(value: ProductSort): string {
  return {
    relevance: "Релевантность",
    protein_desc: "Белок",
    price_asc: "Цена",
    name_asc: "А-Я",
  }[value];
}

function formatPrice(offer: ProductOfferDto | null | undefined): string {
  if (!offer?.priceValue) return "Цена неизвестна";
  return `${offer.priceValue.toFixed(2)} ₽`;
}

function flagByKey(flags: IngredientFlagDto[], key: IngredientFlagKey): IngredientFlagDto | undefined {
  return flags.find((flag) => flag.key === key);
}

function buildProductBadges(product: ProductCardDto): ProductBadge[] {
  const badges: ProductBadge[] = [];
  const protein = product.nutrition?.proteinPer100g;
  if (typeof protein === "number" && protein >= 10) badges.push({ label: `Белок ${Math.round(protein)} г`, tone: "good" });

  const palm = flagByKey(product.flags, "contains_palm_oil");
  if (palm?.value === false && palm.confidence !== "unknown") badges.push({ label: "Без пальмового", tone: "good", title: palm.reason });
  if (palm?.value === true) badges.push({ label: "Пальмовое масло", tone: "bad", title: palm.reason });

  const sugar = flagByKey(product.flags, "contains_added_sugar");
  if (sugar?.value === false && sugar.confidence !== "unknown") badges.push({ label: "Без сахара", tone: "good", title: sugar.reason });
  if (sugar?.value === true) badges.push({ label: "Добавленный сахар", tone: "warn", title: sugar.reason });

  const sweetener = flagByKey(product.flags, "contains_sweetener");
  if (sweetener?.value === true) badges.push({ label: "Подсластители", tone: "warn", title: sweetener.reason });

  if (!badges.length && product.flags.some((flag) => flag.confidence === "unknown")) {
    badges.push({ label: "Состав неизвестен", tone: "neutral" });
  }

  return badges.slice(0, 4);
}

function summarizeConfidence(flags: IngredientFlagDto[], nutrition: NutritionDto | null | undefined): { state: ConfidenceState; label: string } {
  if (flags.some((flag) => flag.confidence === "conflict") || nutrition?.confidence === "conflict") {
    return { state: "conflict", label: confidenceShortText.conflict };
  }
  if (flags.every((flag) => flag.confidence === "unknown") && (!nutrition || nutrition.confidence === "unknown")) {
    return { state: "unknown", label: confidenceShortText.unknown };
  }
  if (flags.some((flag) => flag.confidence === "likely") || nutrition?.confidence === "likely") {
    return { state: "likely", label: confidenceShortText.likely };
  }
  return { state: "confirmed", label: confidenceShortText.confirmed };
}

function Root() {
  const params = new URLSearchParams(window.location.search);
  if (window.location.pathname === "/preview/mobile") return <PhonePreview />;
  return <App embedded={params.get("embed") === "1"} />;
}

createRoot(document.getElementById("root")!).render(<Root />);
