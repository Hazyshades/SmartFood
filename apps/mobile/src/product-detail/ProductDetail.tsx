import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Bookmark, BookmarkCheck, Info, ListPlus, X } from "lucide-react-native";
import type { ProductDetailDto } from "@smartfood/shared";
import { useAnalytics } from "../analytics/index.js";
import { useSaved } from "../saved/index.js";
import { useShoppingList } from "../shopping-list/index.js";
import { ConfidenceBadge, styles } from "../shared-ui/index.js";

export function ProductDetail({ product, onClose }: { product: ProductDetailDto; onClose: () => void }) {
  const { analytics } = useAnalytics();
  const { isSaved, toggle } = useSaved();
  const { add } = useShoppingList();
  const sourceUrl = product.sourceUrls[0];
  const retailerCode = product.bestOffer?.retailerCode ?? "unknown";
  const saved = isSaved(product.id);

  const addToList = () => {
    add({
      id: `product_${product.id}_${Date.now().toString(36)}`,
      productId: product.id,
      title: product.name,
      checked: false,
      addedAt: new Date().toISOString(),
      checkedAt: null,
    });
  };

  const handleSave = () => {
    toggle({
      productId: product.id,
      savedAt: new Date().toISOString(),
      cardSnapshot: {
        id: product.id,
        name: product.name,
        brand: product.brand,
        packageText: product.packageText,
        imageUrl: product.imageUrl,
        nutrition: product.nutrition,
        flags: product.flags,
        bestOffer: product.bestOffer,
      },
    });
  };

  return (
    <View style={styles.sheetOverlay}>
      <View style={styles.sheet}>
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle} numberOfLines={2}>{product.name}</Text>
          <Pressable accessibilityLabel="Закрыть карточку" style={styles.iconButton} onPress={onClose}>
            <X size={20} color="#1d2633" />
          </Pressable>
        </View>
        <ScrollView>
          <View style={detailStyles.actionRow}>
            <Pressable
              accessibilityLabel={saved ? "Убрать из сохранённых" : "Сохранить продукт"}
              accessibilityState={{ selected: saved }}
              onPress={handleSave}
              style={detailStyles.actionButton}
            >
              {saved ? <BookmarkCheck size={18} color="#1f6d4a" /> : <Bookmark size={18} color="#17202c" />}
              <Text style={detailStyles.actionText}>{saved ? "Сохранено" : "Сохранить"}</Text>
            </Pressable>
            <Pressable
              accessibilityLabel="Добавить в список покупок"
              onPress={addToList}
              style={detailStyles.actionButton}
            >
              <ListPlus size={18} color="#17202c" />
              <Text style={detailStyles.actionText}>В список</Text>
            </Pressable>
          </View>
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

const detailStyles = StyleSheet.create({
  actionRow: { flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  actionButton: {
    flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    borderRadius: 8, borderWidth: 1, borderColor: "#d8dee8", backgroundColor: "#ffffff",
  },
  actionText: { color: "#17202c", fontWeight: "700" },
});
