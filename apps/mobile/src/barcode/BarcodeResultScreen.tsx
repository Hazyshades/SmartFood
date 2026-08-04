import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { BarcodeLookupDto } from "@smartfood/shared";
import { resolveResultCopy } from "./result-copy.js";

export interface BarcodeResultScreenProps {
  dto: BarcodeLookupDto;
  onScanAgain(): void;
  onOpenLocalProduct(productId: string): void;
  onClose(): void;
}

/**
 * Source-aware result view. Renders provenance, confidence, freshness and
 * primary actions; never hides the source or shows fake offer slots.
 */
export function BarcodeResultScreen({ dto, onScanAgain, onOpenLocalProduct, onClose }: BarcodeResultScreenProps) {
  const copy = resolveResultCopy(dto);
  const localProductId = dto.match === "local" ? dto.product?.id : null;

  return (
    <ScrollView contentContainerStyle={resultStyles.body}>
      <View style={[resultStyles.badge, resultStyles[copy.provenanceTone]]}>
        <Text style={resultStyles.badgeText}>{copy.provenance}</Text>
      </View>

      <Text style={resultStyles.title}>{copy.title}</Text>

      <View style={resultStyles.metaRow}>
        <View style={resultStyles.metaChip}>
          <Text style={resultStyles.metaLabel}>Уверенность</Text>
          <Text style={resultStyles.metaValue}>{copy.confidenceLabel}</Text>
        </View>
        {copy.freshnessLabel ? (
          <View style={resultStyles.metaChip}>
            <Text style={resultStyles.metaLabel}>Свежесть</Text>
            <Text style={resultStyles.metaValue}>{copy.freshnessLabel}</Text>
          </View>
        ) : null}
      </View>

      {dto.normalizedBarcode ? (
        <Text style={resultStyles.barcode}>EAN: {dto.normalizedBarcode}</Text>
      ) : (
        <Text style={resultStyles.barcode}>Ввод: {dto.barcode}</Text>
      )}

      {copy.hint ? <Text style={resultStyles.hint}>{copy.hint}</Text> : null}

      {dto.match === "external" && dto.externalProduct?.sourceUrl ? (
        <Text style={resultStyles.sourceLink}>Open Food Facts: {dto.externalProduct.sourceUrl}</Text>
      ) : null}

      <View style={resultStyles.actions}>
        {localProductId ? (
          <Pressable
            accessibilityLabel="Открыть карточку в каталоге"
            style={({ pressed }) => [resultStyles.primaryButton, pressed && resultStyles.buttonPressed]}
            onPress={() => onOpenLocalProduct(localProductId)}
          >
            <Text style={resultStyles.primaryButtonText}>Открыть в каталоге</Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityLabel="Сканировать снова"
          style={({ pressed }) => [resultStyles.secondaryButton, pressed && resultStyles.buttonPressed]}
          onPress={onScanAgain}
        >
          <Text style={resultStyles.secondaryButtonText}>Сканировать снова</Text>
        </Pressable>
        <Pressable
          accessibilityLabel="Закрыть сканер"
          style={({ pressed }) => [resultStyles.secondaryButton, pressed && resultStyles.buttonPressed]}
          onPress={onClose}
        >
          <Text style={resultStyles.secondaryButtonText}>Закрыть</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const resultStyles = StyleSheet.create({
  body: { padding: 20, gap: 16 },
  badge: { alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  local: { backgroundColor: "#dff1e6" },
  external: { backgroundColor: "#e5eefc" },
  none: { backgroundColor: "#f0e2e2" },
  badgeText: { fontSize: 12, fontWeight: "700", color: "#17202c" },
  title: { fontSize: 22, fontWeight: "800", color: "#17202c" },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  metaChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: "#ffffff", borderWidth: 1, borderColor: "#d8dee8" },
  metaLabel: { fontSize: 11, color: "#667085" },
  metaValue: { fontSize: 13, fontWeight: "700", color: "#17202c" },
  barcode: { fontSize: 13, color: "#667085" },
  hint: { fontSize: 14, color: "#8a4a00", backgroundColor: "#fff8e1", padding: 12, borderRadius: 8, borderWidth: 1, borderColor: "#ffe082" },
  sourceLink: { fontSize: 12, color: "#1f4d94" },
  actions: { gap: 8, marginTop: 8 },
  primaryButton: { minHeight: 48, borderRadius: 8, backgroundColor: "#1f6d4a", alignItems: "center", justifyContent: "center" },
  primaryButtonText: { color: "#ffffff", fontWeight: "700" },
  secondaryButton: { minHeight: 48, borderRadius: 8, backgroundColor: "#eef2f7", alignItems: "center", justifyContent: "center" },
  secondaryButtonText: { color: "#17202c", fontWeight: "600" },
  buttonPressed: { opacity: 0.85 },
});
