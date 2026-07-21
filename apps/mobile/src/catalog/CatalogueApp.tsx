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
import { api, buildCatalogueQuery, type FiltersResponse } from "../api/index.js";
import { FilterControls } from "../filters/index.js";
import {
  closeProductDetail,
  createInitialCatalogueNavState,
  isProductDetailView,
  openProductDetail,
} from "../navigation/index.js";
import { ProductDetail } from "../product-detail/index.js";
import { styles } from "../shared-ui/index.js";
import { ProductCard } from "./ProductCard.js";

export function CatalogueApp() {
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

  useEffect(() => {
    Promise.all([
      api<CityDto[]>("/cities"),
      api<FiltersResponse>("/filters"),
    ])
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

  const queryString = useMemo(
    () =>
      buildCatalogueQuery({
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
    setNav((current) => openProductDetail(current, id));
    const product = await api<ProductDetailDto>(`/products/${id}`);
    setDetail(product);
  };

  const closeDetail = () => {
    setNav((current) => closeProductDetail(current));
    setDetail(null);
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

        {error ? <Text style={styles.error}>{error}</Text> : null}
        {loading ? <ActivityIndicator style={styles.loader} color="#25734d" /> : null}

        <View style={styles.productsList}>
          {products.map((product) => (
            <ProductCard key={product.id} product={product} onPress={() => openDetail(product.id)} />
          ))}
        </View>
      </ScrollView>

      {isProductDetailView(nav) && detail ? <ProductDetail product={detail} onClose={closeDetail} /> : null}
    </SafeAreaView>
  );
}
