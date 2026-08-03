import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Bookmark, BookmarkCheck } from "lucide-react-native";
import { COMPARISON_MAX_ITEMS, resolveOfferFreshness } from "@smartfood/shared";
import type { ProductCardDto } from "@smartfood/shared";
import { useSaved } from "../saved/index.js";
import { ConfidenceBadge, Macro, styles } from "../shared-ui/index.js";

export interface ProductCardProps {
  product: ProductCardDto;
  selectedProductIds: string[];
  onPress(): void;
  onToggleSelection(productId: string): void;
}

export function ProductCard({ product, selectedProductIds, onPress, onToggleSelection }: ProductCardProps) {
  const { isSaved, toggle } = useSaved();
  const importantFlags = product.flags.filter((flag) => flag.value === true || flag.confidence === "unknown").slice(0, 3);
  const isSelected = selectedProductIds.includes(product.id);
  const selectionDisabled = !isSelected && selectedProductIds.length >= COMPARISON_MAX_ITEMS;
  const freshness = resolveOfferFreshness(product.bestOffer?.observedAt);
  const freshnessStyle = freshness === "stale"
    ? styles.freshnessPillStale
    : freshness === "unknown"
      ? styles.freshnessPillUnknown
      : undefined;
  const freshnessTextStyle = freshness === "stale"
    ? styles.freshnessPillTextStale
    : freshness === "unknown"
      ? styles.freshnessPillTextUnknown
      : undefined;
  const saved = isSaved(product.id);

  const handleSaveToggle = () => {
    toggle({
      productId: product.id,
      savedAt: new Date().toISOString(),
      cardSnapshot: product,
    });
  };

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
        <View style={[styles.freshnessPill, freshnessStyle]}>
          <Text style={[styles.freshnessPillText, freshnessTextStyle]}>Данные: {freshness}</Text>
        </View>
      </View>
      <View style={cardStyles.actions}>
        <Pressable
          accessibilityLabel={saved ? `Убрать ${product.name} из сохранённых` : `Сохранить ${product.name}`}
          accessibilityState={{ selected: saved }}
          onPress={handleSaveToggle}
          style={cardStyles.saveButton}
        >
          {saved ? <BookmarkCheck size={20} color="#1f6d4a" /> : <Bookmark size={20} color="#667085" />}
        </Pressable>
        <Pressable
          accessibilityLabel={isSelected ? `Убрать ${product.name} из сравнения` : `Добавить ${product.name} к сравнению`}
          accessibilityState={{ checked: isSelected, disabled: selectionDisabled }}
          disabled={selectionDisabled}
          onPress={() => onToggleSelection(product.id)}
          style={[styles.selectionButton, isSelected && styles.selectionButtonActive]}
        >
          <Text style={[styles.selectionButtonText, isSelected && styles.selectionButtonTextActive]}>
            {isSelected ? "✓" : "+"}
          </Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

const cardStyles = StyleSheet.create({
  actions: { justifyContent: "space-between", alignItems: "center", gap: 8 },
  saveButton: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f1f4f8",
  },
});
