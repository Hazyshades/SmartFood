import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  ArrowDownUp,
  Barcode,
  Check,
  Info,
  MapPin,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react-native";
import type {
  CityDto,
  FilterPresetDto,
  IngredientFlagKey,
  ProductCardDto,
  ProductDetailDto,
  ProductSort,
  RetailerCode,
  RetailerDto,
} from "@smartfood/shared";

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000";

type FiltersResponse = {
  flags: Array<{ key: IngredientFlagKey; label: string }>;
  presets: FilterPresetDto[];
};

const confidenceTone: Record<string, { text: string; color: string; bg: string }> = {
  confirmed: { text: "подтверждено", color: "#155e35", bg: "#ddf7e8" },
  likely: { text: "вероятно", color: "#6b5200", bg: "#fff1bf" },
  unknown: { text: "неизвестно", color: "#5b6472", bg: "#edf1f7" },
  conflict: { text: "конфликт", color: "#8a1f1f", bg: "#fde3e3" },
};

export default function App() {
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

  useEffect(() => {
    Promise.all([
      fetchJson<CityDto[]>("/cities"),
      fetchJson<FiltersResponse>("/filters"),
    ])
      .then(([cityList, filterList]) => {
        setCities(cityList);
        setFilters(filterList);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  useEffect(() => {
    fetchJson<RetailerDto[]>(`/retailers?cityId=${encodeURIComponent(cityId)}`)
      .then(setRetailers)
      .catch((err: Error) => setError(err.message));
  }, [cityId]);

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set("cityId", cityId);
    params.set("pageSize", "40");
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
    fetchJson<{ items: ProductCardDto[]; total: number }>(`/products?${queryString}`)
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
    const product = await fetchJson<ProductDetailDto>(`/products/${id}`);
    setDetail(product);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.header}>
        <View>
          <Text style={styles.appName}>SmartFood</Text>
          <Text style={styles.subtle}>{total} продуктов</Text>
        </View>
        <Pressable style={styles.iconButton} accessibilityLabel="Barcode lookup">
          <Barcode size={22} color="#1d2633" />
        </Pressable>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <View style={styles.searchRow}>
          <Search size={20} color="#667085" />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Название, бренд, состав"
            placeholderTextColor="#8a94a6"
            style={styles.searchInput}
            returnKeyType="search"
          />
          {q ? (
            <Pressable onPress={() => setQ("")} style={styles.clearButton}>
              <X size={18} color="#667085" />
            </Pressable>
          ) : null}
        </View>

        <SectionTitle icon={<MapPin size={18} color="#445064" />} title="Город" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {cities.map((city) => (
            <Chip key={city.id} label={city.name} selected={cityId === city.id} onPress={() => setCityId(city.id)} />
          ))}
        </ScrollView>

        <SectionTitle icon={<SlidersHorizontal size={18} color="#445064" />} title="Сети" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {retailers.map((retailer) => (
            <Chip
              key={retailer.code}
              label={retailer.name}
              selected={selectedRetailers.includes(retailer.code)}
              disabled={!retailer.hasData}
              onPress={() => toggleArray(selectedRetailers, retailer.code, setSelectedRetailers)}
            />
          ))}
        </ScrollView>

        <SectionTitle icon={<Check size={18} color="#445064" />} title="Пресеты" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          <Chip label="Все" selected={!selectedPreset} onPress={() => setSelectedPreset("")} />
          {filters.presets.map((preset) => (
            <Chip key={preset.slug} label={preset.name} selected={selectedPreset === preset.slug} onPress={() => setSelectedPreset(preset.slug)} />
          ))}
        </ScrollView>

        <View style={styles.controlsGrid}>
          {filters.flags.map((flag) => (
            <View key={flag.key} style={styles.toggleLine}>
              <Text style={styles.toggleLabel}>{flag.label}</Text>
              <Switch
                value={excludeFlags.includes(flag.key)}
                onValueChange={() => toggleArray(excludeFlags, flag.key, setExcludeFlags)}
                trackColor={{ false: "#d8dee8", true: "#9fd5bd" }}
                thumbColor={excludeFlags.includes(flag.key) ? "#25734d" : "#f7f9fc"}
              />
            </View>
          ))}
        </View>

        <View style={styles.nutritionRow}>
          <View>
            <Text style={styles.controlLabel}>Белок от</Text>
            <Text style={styles.metric}>{minProtein} г</Text>
          </View>
          <View style={styles.stepper}>
            <Pressable style={styles.stepButton} onPress={() => setMinProtein(Math.max(0, minProtein - 5))}>
              <Text style={styles.stepText}>-</Text>
            </Pressable>
            <Pressable style={styles.stepButton} onPress={() => setMinProtein(Math.min(60, minProtein + 5))}>
              <Text style={styles.stepText}>+</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.sortRow}>
          <ArrowDownUp size={18} color="#445064" />
          {(["relevance", "protein_desc", "price_asc", "name_asc"] as ProductSort[]).map((option) => (
            <Chip key={option} label={sortLabel(option)} selected={sort === option} onPress={() => setSort(option)} small />
          ))}
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        {loading ? <ActivityIndicator style={styles.loader} color="#25734d" /> : null}

        <View style={styles.productsList}>
          {products.map((product) => (
            <ProductCard key={product.id} product={product} onPress={() => openDetail(product.id)} />
          ))}
        </View>
      </ScrollView>

      {detail ? <ProductDetail product={detail} onClose={() => setDetail(null)} /> : null}
    </SafeAreaView>
  );
}

function ProductCard({ product, onPress }: { product: ProductCardDto; onPress: () => void }) {
  const importantFlags = product.flags.filter((flag) => flag.value === true || flag.confidence === "unknown").slice(0, 3);
  return (
    <Pressable style={styles.productCard} onPress={onPress}>
      <Image source={{ uri: product.imageUrl ?? "https://dummyimage.com/160x160/f1f4f8/7a8494.png&text=SF" }} style={styles.productImage} />
      <View style={styles.productBody}>
        <Text style={styles.productName} numberOfLines={3}>{product.name}</Text>
        <Text style={styles.productMeta} numberOfLines={1}>
          {[product.brand, product.packageText].filter(Boolean).join(" · ") || "Карточка продукта"}
        </Text>
        <View style={styles.macroRow}>
          <Macro label="Б" value={product.nutrition?.proteinPer100g} />
          <Macro label="Ж" value={product.nutrition?.fatPer100g} />
          <Macro label="У" value={product.nutrition?.carbsPer100g} />
          <Macro label="ккал" value={product.nutrition?.kcalPer100g} />
        </View>
        <View style={styles.flagRow}>
          {importantFlags.map((flag) => (
            <ConfidenceBadge key={flag.key} label={flag.value === true ? flag.label : "данные"} confidence={flag.confidence} />
          ))}
        </View>
        <Text style={styles.priceText}>
          {product.bestOffer?.priceValue ? `${product.bestOffer.priceValue.toFixed(2)} ₽` : "Цена неизвестна"}
        </Text>
      </View>
    </Pressable>
  );
}

function ProductDetail({ product, onClose }: { product: ProductDetailDto; onClose: () => void }) {
  return (
    <View style={styles.sheetOverlay}>
      <View style={styles.sheet}>
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle} numberOfLines={2}>{product.name}</Text>
          <Pressable style={styles.iconButton} onPress={onClose}>
            <X size={20} color="#1d2633" />
          </Pressable>
        </View>
        <ScrollView>
          <Text style={styles.detailIngredients}>{product.ingredientsText ?? "Состав неизвестен"}</Text>
          <View style={styles.detailFlags}>
            {product.flags.map((flag) => (
              <View key={flag.key} style={styles.detailFlag}>
                <Info size={16} color="#445064" />
                <View style={styles.detailFlagText}>
                  <Text style={styles.detailFlagTitle}>{flag.label}</Text>
                  <Text style={styles.productMeta}>{flag.reason}</Text>
                </View>
                <ConfidenceBadge label={flag.value === true ? "есть" : flag.value === false ? "нет" : "?"} confidence={flag.confidence} />
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

function Macro({ label, value }: { label: string; value: number | null | undefined }) {
  return (
    <View style={styles.macro}>
      <Text style={styles.macroLabel}>{label}</Text>
      <Text style={styles.macroValue}>{value === null || value === undefined ? "-" : Math.round(value * 10) / 10}</Text>
    </View>
  );
}

function ConfidenceBadge({ label, confidence }: { label: string; confidence: string }) {
  const tone = confidenceTone[confidence] ?? confidenceTone.unknown;
  return (
    <View style={[styles.badge, { backgroundColor: tone.bg }]}>
      <Text style={[styles.badgeText, { color: tone.color }]}>{label}: {tone.text}</Text>
    </View>
  );
}

function SectionTitle({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <View style={styles.sectionTitle}>
      {icon}
      <Text style={styles.sectionText}>{title}</Text>
    </View>
  );
}

function Chip({ label, selected, disabled, small, onPress }: { label: string; selected: boolean; disabled?: boolean; small?: boolean; onPress: () => void }) {
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected, disabled && styles.chipDisabled, small && styles.chipSmall]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected, disabled && styles.chipTextDisabled]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

async function fetchJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_URL}${path}`);
  if (!response.ok) {
    throw new Error(`API ${response.status}: ${path}`);
  }
  return response.json() as Promise<T>;
}

function toggleArray<T>(values: T[], value: T, setValues: (next: T[]) => void) {
  setValues(values.includes(value) ? values.filter((x) => x !== value) : [...values, value]);
}

function sortLabel(sort: ProductSort): string {
  return {
    relevance: "Релев.",
    protein_desc: "Белок",
    price_asc: "Цена",
    name_asc: "А-Я",
  }[sort];
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#f7f9fc" },
  header: {
    minHeight: 72,
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#ffffff",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#d8dee8",
  },
  appName: { fontSize: 24, fontWeight: "800", color: "#17202c", letterSpacing: 0 },
  subtle: { marginTop: 2, fontSize: 13, color: "#667085" },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#eef2f7",
  },
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 36 },
  searchRow: {
    height: 48,
    borderRadius: 8,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#d8dee8",
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
  },
  searchInput: { flex: 1, minWidth: 0, paddingHorizontal: 10, color: "#17202c", fontSize: 15 },
  clearButton: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  sectionTitle: { flexDirection: "row", gap: 8, alignItems: "center", marginTop: 18, marginBottom: 8 },
  sectionText: { fontSize: 15, fontWeight: "700", color: "#2b3544" },
  chipsRow: { gap: 8, paddingRight: 16 },
  chip: {
    height: 36,
    maxWidth: 180,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#cfd7e3",
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
  },
  chipSmall: { height: 32, paddingHorizontal: 10 },
  chipSelected: { backgroundColor: "#1f6d4a", borderColor: "#1f6d4a" },
  chipDisabled: { opacity: 0.45 },
  chipText: { fontSize: 14, color: "#2b3544", fontWeight: "600" },
  chipTextSelected: { color: "#ffffff" },
  chipTextDisabled: { color: "#7a8494" },
  controlsGrid: { gap: 8, marginTop: 12 },
  toggleLine: {
    minHeight: 48,
    borderRadius: 8,
    paddingHorizontal: 12,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#d8dee8",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  toggleLabel: { flex: 1, minWidth: 0, paddingRight: 12, color: "#17202c", fontSize: 15, fontWeight: "600" },
  nutritionRow: {
    marginTop: 12,
    minHeight: 64,
    padding: 12,
    borderRadius: 8,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#d8dee8",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  controlLabel: { color: "#667085", fontSize: 13 },
  metric: { marginTop: 2, color: "#17202c", fontSize: 20, fontWeight: "800" },
  stepper: { flexDirection: "row", gap: 8 },
  stepButton: {
    width: 42,
    height: 42,
    borderRadius: 8,
    backgroundColor: "#eef2f7",
    alignItems: "center",
    justifyContent: "center",
  },
  stepText: { fontSize: 22, fontWeight: "800", color: "#17202c" },
  sortRow: { marginTop: 14, flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  error: { marginTop: 14, color: "#9b2c2c", fontSize: 14, fontWeight: "600" },
  loader: { marginTop: 18 },
  productsList: { marginTop: 14, gap: 10 },
  productCard: {
    minHeight: 148,
    borderRadius: 8,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#d8dee8",
    flexDirection: "row",
    padding: 10,
    gap: 12,
  },
  productImage: { width: 112, height: 112, borderRadius: 8, backgroundColor: "#eef2f7" },
  productBody: { flex: 1, minWidth: 0 },
  productName: { fontSize: 15, lineHeight: 20, fontWeight: "800", color: "#17202c" },
  productMeta: { marginTop: 4, color: "#667085", fontSize: 12, lineHeight: 16 },
  macroRow: { flexDirection: "row", gap: 6, marginTop: 8, flexWrap: "wrap" },
  macro: { minWidth: 42, height: 34, borderRadius: 8, backgroundColor: "#f2f5f9", alignItems: "center", justifyContent: "center" },
  macroLabel: { color: "#667085", fontSize: 10, fontWeight: "700" },
  macroValue: { color: "#17202c", fontSize: 12, fontWeight: "800" },
  flagRow: { flexDirection: "row", flexWrap: "wrap", gap: 5, marginTop: 8 },
  badge: { minHeight: 24, maxWidth: 180, borderRadius: 6, paddingHorizontal: 7, alignItems: "center", justifyContent: "center" },
  badgeText: { fontSize: 11, fontWeight: "700" },
  priceText: { marginTop: 8, color: "#1f6d4a", fontSize: 16, fontWeight: "900" },
  sheetOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: "flex-end",
    backgroundColor: "rgba(23,32,44,0.24)",
  },
  sheet: {
    maxHeight: "82%",
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    backgroundColor: "#ffffff",
    padding: 16,
  },
  sheetHeader: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 },
  sheetTitle: { flex: 1, minWidth: 0, fontSize: 18, lineHeight: 23, color: "#17202c", fontWeight: "900" },
  detailIngredients: { color: "#2b3544", fontSize: 14, lineHeight: 21 },
  detailFlags: { gap: 8, marginTop: 14 },
  detailFlag: {
    minHeight: 62,
    borderRadius: 8,
    backgroundColor: "#f7f9fc",
    borderWidth: 1,
    borderColor: "#d8dee8",
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  detailFlagText: { flex: 1, minWidth: 0 },
  detailFlagTitle: { color: "#17202c", fontSize: 14, fontWeight: "800" },
});
