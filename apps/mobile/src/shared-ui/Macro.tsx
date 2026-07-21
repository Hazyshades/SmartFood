import { Text, View } from "react-native";
import { styles } from "./styles.js";

export function Macro({ label, value }: { label: string; value: number | null | undefined }) {
  return (
    <View style={styles.macro}>
      <Text style={styles.macroLabel}>{label}</Text>
      <Text style={styles.macroValue}>{value === null || value === undefined ? "-" : Math.round(value * 10) / 10}</Text>
    </View>
  );
}
