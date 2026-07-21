import { Pressable, Text } from "react-native";
import { styles } from "./styles.js";

export function Chip({
  label,
  selected,
  disabled,
  small,
  onPress,
}: {
  label: string;
  selected: boolean;
  disabled?: boolean;
  small?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected, disabled && styles.chipDisabled, small && styles.chipSmall]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected, disabled && styles.chipTextDisabled]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}
