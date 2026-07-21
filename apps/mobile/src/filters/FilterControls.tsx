import { Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { ArrowDownUp, Check, MapPin, Search, SlidersHorizontal, X } from "lucide-react-native";
import type { CityDto, IngredientFlagKey, ProductSort, RetailerCode, RetailerDto } from "@smartfood/shared";
import type { FiltersResponse } from "../api/index.js";
import { Chip, SectionTitle, sortLabel, styles, toggleArray } from "../shared-ui/index.js";

export type FilterControlsProps = {
  q: string;
  setQ: (value: string) => void;
  cities: CityDto[];
  cityId: string;
  setCityId: (value: string) => void;
  retailers: RetailerDto[];
  selectedRetailers: RetailerCode[];
  setSelectedRetailers: (value: RetailerCode[]) => void;
  filters: FiltersResponse;
  selectedPreset: string;
  setSelectedPreset: (value: string) => void;
  excludeFlags: IngredientFlagKey[];
  setExcludeFlags: (value: IngredientFlagKey[]) => void;
  minProtein: number;
  setMinProtein: (value: number) => void;
  sort: ProductSort;
  setSort: (value: ProductSort) => void;
};

export function FilterControls({
  q,
  setQ,
  cities,
  cityId,
  setCityId,
  retailers,
  selectedRetailers,
  setSelectedRetailers,
  filters,
  selectedPreset,
  setSelectedPreset,
  excludeFlags,
  setExcludeFlags,
  minProtein,
  setMinProtein,
  sort,
  setSort,
}: FilterControlsProps) {
  return (
    <>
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
    </>
  );
}
