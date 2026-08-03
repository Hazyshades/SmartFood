import { useEffect } from "react";
import type { ReactNode } from "react";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import { resolveOfferFreshness } from "@smartfood/shared";
import type { ProductCardDto } from "@smartfood/shared";
import { useAnalytics } from "../analytics/index.js";
import { styles } from "../shared-ui/index.js";
import { buildComparisonRows } from "./comparison-rows.js";
import { formatPricePerUnit } from "./format-price-per-unit.js";

export interface ComparisonScreenProps {
  products: ProductCardDto[];
  onClose(): void;
}

export function ComparisonScreen({ products, onClose }: ComparisonScreenProps) {
  const { analytics } = useAnalytics();
  const rows = buildComparisonRows(products);

  useEffect(() => {
    analytics.track("comparison_viewed", { itemCount: rows.length });
  }, [analytics, rows.length]);

  return (
    <View style={styles.comparisonOverlay}>
      <View style={styles.comparisonScreen}>
        <View style={styles.comparisonHeader}>
          <Text style={styles.comparisonTitle}>Сравнение</Text>
          <Pressable accessibilityLabel="Закрыть сравнение" onPress={onClose} style={styles.iconButton}>
            <Text style={styles.comparisonCloseText}>×</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.comparisonColumns}>
          {rows.map((row) => {
            const freshness = resolveOfferFreshness(row.bestOffer?.observedAt);
            const retailerCode = row.bestOffer?.retailerCode ?? "unknown";
            const sourceUrl = row.bestOffer?.sourceUrl;
            return (
              <View key={row.id} style={styles.comparisonColumn}>
                <Pressable
                  accessibilityLabel={`Открыть ${row.name}`}
                  onPress={() => analytics.track("product_opened", { productId: row.id, source: "compare" })}
                  style={styles.comparisonProductButton}
                >
                  <Text style={styles.comparisonProductName}>{row.name}</Text>
                  {row.brand ? <Text style={styles.productMeta}>{row.brand}</Text> : null}
                </Pressable>

                <ComparisonSection title="Ритейлер / лучшее предложение">
                  <Text style={styles.comparisonValue}>{row.bestOffer?.retailerName ?? "Нет предложения"}</Text>
                  <Text style={styles.comparisonSubtle}>{freshness}</Text>
                  {sourceUrl ? (
                    <Pressable
                      accessibilityLabel={`Открыть предложение ${row.bestOffer?.retailerName ?? "ритейлера"}`}
                      onPress={() => {
                        analytics.track("store_link_clicked", { retailerCode });
                        void Linking.openURL(sourceUrl);
                      }}
                      style={styles.storeLinkButton}
                    >
                      <Text style={styles.storeLinkText}>К предложению</Text>
                    </Pressable>
                  ) : null}
                </ComparisonSection>

                <ComparisonSection title="Цена">
                  <Text style={styles.comparisonValue}>
                    {row.bestOffer?.priceValue == null ? "Цена неизвестна" : `${row.bestOffer.priceValue.toFixed(2)} ₽`}
                  </Text>
                  <Text style={styles.comparisonSubtle}>{formatPricePerUnit(row.pricePerUnit)}</Text>
                </ComparisonSection>

                <ComparisonSection title="БЖУ + ккал">
                  <Text style={styles.comparisonValue}>
                    Б {row.proteinPer100g ?? "—"} · Ж {row.fatPer100g ?? "—"} · У {row.carbsPer100g ?? "—"}
                  </Text>
                  <Text style={styles.comparisonSubtle}>{row.kcalPer100g ?? "—"} ккал / 100 г</Text>
                </ComparisonSection>

                <ComparisonSection title="Флаги">
                  <Text style={styles.comparisonValue}>Есть: {row.flagsPresent.join(", ") || "—"}</Text>
                  <Text style={styles.comparisonSubtle}>Нет: {row.flagsAbsent.join(", ") || "—"}</Text>
                </ComparisonSection>

                <ComparisonSection title="Доверие">
                  <Text style={styles.comparisonValue}>{row.confidenceState}</Text>
                </ComparisonSection>
              </View>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
}

function ComparisonSection({ children, title }: { children: ReactNode; title: string }) {
  return (
    <View style={styles.comparisonSection}>
      <Text style={styles.comparisonSectionTitle}>{title}</Text>
      {children}
    </View>
  );
}
