import { Image, Pressable, Text, View } from "react-native";
import type { ProductCardDto } from "@smartfood/shared";
import { ConfidenceBadge, Macro, styles } from "../shared-ui/index.js";

export function ProductCard({ product, onPress }: { product: ProductCardDto; onPress: () => void }) {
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
