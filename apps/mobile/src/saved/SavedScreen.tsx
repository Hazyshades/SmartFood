import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { X } from "lucide-react-native";
import { useSaved } from "./context.js";

export interface SavedScreenProps {
  onOpenProduct(productId: string): void;
}

export function SavedScreen({ onOpenProduct }: SavedScreenProps) {
  const { list, remove } = useSaved();
  if (list.items.length === 0) {
    return (
      <View style={savedStyles.empty}>
        <Text style={savedStyles.emptyTitle}>Ничего не сохранено</Text>
        <Text style={savedStyles.emptyHint}>Нажмите «Сохранить» на карточке продукта, чтобы вернуться к нему позже.</Text>
      </View>
    );
  }
  return (
    <ScrollView contentContainerStyle={savedStyles.list}>
      {list.items.map((item) => {
        const snapshot = item.cardSnapshot ?? {};
        const rawTitle = typeof snapshot === "object" && snapshot !== null && "name" in snapshot ? snapshot.name : null;
        const title = typeof rawTitle === "string" ? rawTitle : `Товар ${item.productId}`;
        return (
          <View key={item.productId} style={savedStyles.card}>
            <Pressable accessibilityLabel={`Открыть ${title}`} onPress={() => onOpenProduct(item.productId)} style={savedStyles.cardBody}>
              <Text style={savedStyles.title}>{title}</Text>
              <Text style={savedStyles.timestamp}>Сохранено: {formatDate(item.savedAt)}</Text>
            </Pressable>
            <Pressable
              accessibilityLabel={`Удалить ${title}`}
              onPress={() => remove(item.productId)}
              style={savedStyles.removeButton}
            >
              <X size={20} color="#17202c" />
            </Pressable>
          </View>
        );
      })}
    </ScrollView>
  );
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("ru-RU");
  } catch {
    return iso;
  }
}

const savedStyles = StyleSheet.create({
  empty: { flex: 1, padding: 24, alignItems: "center", justifyContent: "center", gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: "#17202c" },
  emptyHint: { fontSize: 13, color: "#667085", textAlign: "center" },
  list: { padding: 16, gap: 12 },
  card: {
    flexDirection: "row", alignItems: "center", padding: 12, borderRadius: 8,
    borderWidth: 1, borderColor: "#d8dee8", backgroundColor: "#ffffff",
  },
  cardBody: { flex: 1, minWidth: 0 },
  title: { fontSize: 15, fontWeight: "700", color: "#17202c" },
  timestamp: { marginTop: 2, fontSize: 12, color: "#667085" },
  removeButton: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
});
