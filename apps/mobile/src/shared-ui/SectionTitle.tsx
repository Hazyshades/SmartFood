import type React from "react";
import { Text, View } from "react-native";
import { styles } from "./styles.js";

export function SectionTitle({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <View style={styles.sectionTitle}>
      {icon}
      <Text style={styles.sectionText}>{title}</Text>
    </View>
  );
}
