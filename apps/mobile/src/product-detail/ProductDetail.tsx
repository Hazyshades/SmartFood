import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import { Info, X } from "lucide-react-native";
import type { ProductDetailDto } from "@smartfood/shared";
import { useAnalytics } from "../analytics/index.js";
import { ConfidenceBadge, styles } from "../shared-ui/index.js";

export function ProductDetail({ product, onClose }: { product: ProductDetailDto; onClose: () => void }) {
  const { analytics } = useAnalytics();
  const sourceUrl = product.sourceUrls[0];
  const retailerCode = product.bestOffer?.retailerCode ?? "unknown";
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
          {sourceUrl ? (
            <Pressable
              accessibilityLabel="Открыть источник предложения"
              onPress={() => {
                analytics.track("store_link_clicked", { retailerCode });
                void Linking.openURL(sourceUrl);
              }}
              style={styles.storeLinkButton}
            >
              <Text style={styles.storeLinkText}>К предложению</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </View>
    </View>
  );
}
