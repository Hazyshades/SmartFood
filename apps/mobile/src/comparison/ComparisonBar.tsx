import { Pressable, Text, View } from "react-native";
import { canOpenComparison } from "@smartfood/shared";
import { styles } from "../shared-ui/index.js";

export interface ComparisonBarProps {
  selectedProductIds: string[];
  onCompare(): void;
  onClear(): void;
}

export function ComparisonBar({ selectedProductIds, onCompare, onClear }: ComparisonBarProps) {
  const canCompare = canOpenComparison(selectedProductIds);
  return (
    <View style={styles.comparisonBar}>
      <Text style={styles.comparisonCount}>{selectedProductIds.length} выбрано</Text>
      <View style={styles.comparisonActions}>
        <Pressable
          accessibilityLabel="Очистить сравнение"
          onPress={onClear}
          style={styles.comparisonClearButton}
        >
          <Text style={styles.comparisonClearText}>Очистить</Text>
        </Pressable>
        <Pressable
          accessibilityLabel="Сравнить выбранные продукты"
          disabled={!canCompare}
          onPress={onCompare}
          style={[styles.comparisonButton, !canCompare && styles.comparisonButtonDisabled]}
        >
          <Text style={styles.comparisonButtonText}>Сравнить</Text>
        </Pressable>
      </View>
    </View>
  );
}
