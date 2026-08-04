import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Trash2, Check, Plus } from "lucide-react-native";
import { useShoppingList } from "./context.js";

export function ShoppingListScreen() {
  const { list, uncheckedCount, add, remove, toggle, markAll, clearCheckedItems } = useShoppingList();
  const [draft, setDraft] = useState("");

  const submit = () => {
    const title = draft.trim();
    if (!title) {
      return;
    }
    add({
      id: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      productId: null,
      title,
      checked: false,
      addedAt: new Date().toISOString(),
      checkedAt: null,
    });
    setDraft("");
  };

  return (
    <ScrollView contentContainerStyle={listStyles.body}>
      <Text style={listStyles.counter}>Осталось купить: {uncheckedCount}</Text>

      <View style={listStyles.addRow}>
        <TextInput
          accessibilityLabel="Что добавить в список"
          placeholder="Что купить"
          placeholderTextColor="#8b95a5"
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={submit}
          style={listStyles.input}
        />
        <Pressable accessibilityLabel="Добавить в список" onPress={submit} style={listStyles.addButton}>
          <Plus size={20} color="#ffffff" />
          <Text style={listStyles.addButtonText}>Добавить</Text>
        </Pressable>
      </View>

      {list.items.length === 0 ? (
        <Text style={listStyles.empty}>Список пуст. Добавьте товар или откройте продукт и нажмите «В список».</Text>
      ) : (
        list.items.map((item) => (
          <View key={item.id} style={listStyles.item}>
            <Pressable
              accessibilityLabel={item.checked ? `Снять галку с ${item.title}` : `Отметить купленным ${item.title}`}
              onPress={() => toggle(item.id)}
              style={[listStyles.checkbox, item.checked && listStyles.checkboxChecked]}
            >
              {item.checked ? <Check size={16} color="#ffffff" /> : null}
            </Pressable>
            <View style={listStyles.itemBody}>
              <Text style={[listStyles.itemTitle, item.checked && listStyles.itemTitleChecked]}>{item.title}</Text>
              {item.note ? <Text style={listStyles.itemNote}>{item.note}</Text> : null}
            </View>
            <Pressable
              accessibilityLabel={`Удалить ${item.title}`}
              onPress={() => remove(item.id)}
              style={listStyles.removeButton}
            >
              <Trash2 size={18} color="#a93226" />
            </Pressable>
          </View>
        ))
      )}

      {list.items.length > 0 ? (
        <View style={listStyles.actions}>
          <Pressable accessibilityLabel="Отметить всё купленным" onPress={markAll} style={listStyles.secondaryButton}>
            <Text style={listStyles.secondaryButtonText}>Отметить всё купленным</Text>
          </Pressable>
          <Pressable accessibilityLabel="Удалить купленные позиции" onPress={clearCheckedItems} style={listStyles.secondaryButton}>
            <Text style={listStyles.secondaryButtonText}>Убрать купленные</Text>
          </Pressable>
        </View>
      ) : null}
    </ScrollView>
  );
}

const listStyles = StyleSheet.create({
  body: { padding: 16, gap: 12 },
  counter: { fontSize: 14, color: "#667085", fontWeight: "600" },
  addRow: { flexDirection: "row", gap: 8 },
  input: {
    flex: 1, minHeight: 48, borderRadius: 8, borderWidth: 1, borderColor: "#d8dee8",
    backgroundColor: "#ffffff", paddingHorizontal: 12, fontSize: 15, color: "#17202c",
  },
  addButton: {
    minHeight: 48, minWidth: 96, paddingHorizontal: 12, borderRadius: 8, backgroundColor: "#1f6d4a",
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
  },
  addButtonText: { color: "#ffffff", fontWeight: "700" },
  empty: { padding: 24, textAlign: "center", color: "#667085" },
  item: {
    flexDirection: "row", alignItems: "center", padding: 12, borderRadius: 8, gap: 12,
    borderWidth: 1, borderColor: "#d8dee8", backgroundColor: "#ffffff",
  },
  checkbox: {
    width: 44, height: 44, borderRadius: 8, borderWidth: 2, borderColor: "#1f6d4a",
    alignItems: "center", justifyContent: "center",
  },
  checkboxChecked: { backgroundColor: "#1f6d4a" },
  itemBody: { flex: 1, minWidth: 0 },
  itemTitle: { fontSize: 15, fontWeight: "600", color: "#17202c" },
  itemTitleChecked: { textDecorationLine: "line-through", color: "#8b95a5" },
  itemNote: { fontSize: 12, color: "#667085", marginTop: 2 },
  removeButton: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  actions: { flexDirection: "row", gap: 8, flexWrap: "wrap", marginTop: 12 },
  secondaryButton: { minHeight: 44, paddingHorizontal: 14, borderRadius: 8, backgroundColor: "#eef2f7", alignItems: "center", justifyContent: "center" },
  secondaryButtonText: { color: "#17202c", fontWeight: "600" },
});
