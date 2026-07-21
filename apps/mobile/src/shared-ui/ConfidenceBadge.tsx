import { Text, View } from "react-native";
import { confidenceTone } from "./confidence.js";
import { styles } from "./styles.js";

export function ConfidenceBadge({ label, confidence }: { label: string; confidence: string }) {
  const tone = confidenceTone[confidence] ?? confidenceTone.unknown;
  return (
    <View style={[styles.badge, { backgroundColor: tone.bg }]}>
      <Text style={[styles.badgeText, { color: tone.color }]}>{label}: {tone.text}</Text>
    </View>
  );
}
