import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { retailerCodes, ingredientFlagKeys, flagLabels, type IngredientFlagKey, type RetailerCode } from "@smartfood/shared";
import { usePreferences } from "./context.js";

const RETAILER_LABELS: Record<RetailerCode, string> = {
  pyaterochka: "Пятёрочка",
  kuper: "Kuper",
  metro: "METRO",
  magnit: "Магнит",
  vkusvill: "ВкусВилл",
  dixy: "Дикси",
};

export function PreferencesScreen() {
  const { preferences, ready, save } = usePreferences();
  // Seeded empty and filled from the store once: seeding from props at first
  // render would show defaults and let a save overwrite what was persisted.
  const [retailerCodesState, setRetailerCodes] = useState<RetailerCode[]>([]);
  const [excludeFlags, setExcludeFlags] = useState<IngredientFlagKey[]>([]);
  const synced = useRef(false);

  useEffect(() => {
    if (ready && !synced.current) {
      synced.current = true;
      setRetailerCodes(preferences.retailerCodes);
      setExcludeFlags(preferences.excludeFlags);
    }
  }, [ready, preferences]);

  const toggleChip = <T extends string>(collection: T[], value: T): T[] =>
    collection.includes(value) ? collection.filter((entry) => entry !== value) : [...collection, value];

  const commit = () => {
    save({ retailerCodes: retailerCodesState, excludeFlags });
  };

  if (!ready) {
    return (
      <View style={prefStyles.body}>
        <Text>Загрузка настроек…</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={prefStyles.body}>
      <Text style={prefStyles.sectionTitle}>Магазины</Text>
      <View style={prefStyles.chipRow}>
        {retailerCodes.map((code) => {
          const active = retailerCodesState.includes(code);
          return (
            <Pressable
              key={code}
              accessibilityLabel={`Магазин: ${RETAILER_LABELS[code]}`}
              onPress={() => setRetailerCodes((prev) => toggleChip(prev, code))}
              style={[prefStyles.chip, active && prefStyles.chipActive]}
            >
              <Text style={[prefStyles.chipText, active && prefStyles.chipTextActive]}>{RETAILER_LABELS[code]}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={prefStyles.sectionTitle}>Исключить флаги</Text>
      <View style={prefStyles.chipRow}>
        {ingredientFlagKeys.map((flag) => {
          const active = excludeFlags.includes(flag);
          return (
            <Pressable
              key={flag}
              accessibilityLabel={`Исключить: ${flagLabels[flag]}`}
              onPress={() => setExcludeFlags((prev) => toggleChip(prev, flag))}
              style={[prefStyles.chip, active && prefStyles.chipActive]}
            >
              <Text style={[prefStyles.chipText, active && prefStyles.chipTextActive]}>{flagLabels[flag]}</Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable accessibilityLabel="Сделать по умолчанию" onPress={commit} style={prefStyles.saveButton}>
        <Text style={prefStyles.saveButtonText}>Сделать по умолчанию</Text>
      </Pressable>
    </ScrollView>
  );
}

const prefStyles = StyleSheet.create({
  body: { padding: 16, gap: 12 },
  sectionTitle: { fontSize: 14, fontWeight: "700", color: "#2b3544", marginTop: 12 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minHeight: 44, paddingHorizontal: 12, borderRadius: 8,
    borderWidth: 1, borderColor: "#cfd7e3", backgroundColor: "#ffffff",
    alignItems: "center", justifyContent: "center",
  },
  chipActive: { backgroundColor: "#1f6d4a", borderColor: "#1f6d4a" },
  chipText: { color: "#2b3544", fontSize: 13, fontWeight: "600" },
  chipTextActive: { color: "#ffffff" },
  input: {
    minHeight: 48, borderRadius: 8, borderWidth: 1, borderColor: "#d8dee8",
    backgroundColor: "#ffffff", paddingHorizontal: 12, fontSize: 15, color: "#17202c",
  },
  saveButton: {
    marginTop: 8, minHeight: 48, borderRadius: 8, backgroundColor: "#1f6d4a",
    alignItems: "center", justifyContent: "center",
  },
  saveButtonText: { color: "#ffffff", fontWeight: "700" },
});
