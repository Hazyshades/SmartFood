import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { X, ScanBarcode } from "lucide-react-native";
import { useAnalytics } from "../analytics/index.js";
import { createScannerController, type ScannerStatus } from "./scanner-state.js";
import { BarcodeResultScreen } from "./BarcodeResultScreen.js";
import { CameraViewport, type CameraPermissionStatus } from "./CameraViewport.js";

export interface BarcodeScannerScreenProps {
  onClose(): void;
  onOpenLocalProduct(productId: string): void;
}

export function BarcodeScannerScreen({ onClose, onOpenLocalProduct }: BarcodeScannerScreenProps) {
  const { analytics, catalogue } = useAnalytics();
  const [manualInput, setManualInput] = useState("");
  const [status, setStatus] = useState<ScannerStatus>({ kind: "idle" });
  const [permission, setPermission] = useState<CameraPermissionStatus>("undetermined");

  const controller = useMemo(
    () => createScannerController({
      api: { barcodeLookup: (barcode, cityId) => catalogue.barcodeLookup(barcode, cityId) },
      analytics,
      onStatusChange: setStatus,
    }),
    [analytics, catalogue],
  );
  const controllerRef = useRef(controller);
  controllerRef.current = controller;

  const handleCameraScan = useCallback((barcode: string) => {
    void controllerRef.current.submit(barcode, "camera");
  }, []);

  const handlePermissionChange = useCallback((next: CameraPermissionStatus) => {
    setPermission(next);
    if (next === "denied") {
      controllerRef.current.markDenied("permission");
    } else if (next === "unavailable") {
      controllerRef.current.markDenied("unavailable");
    }
  }, []);

  const handleManualSubmit = useCallback(() => {
    if (!manualInput.trim()) {
      return;
    }
    void controllerRef.current.submit(manualInput.trim(), "manual");
  }, [manualInput]);

  useEffect(() => {
    return () => controller.reset();
  }, [controller]);

  if (status.kind === "result") {
    return (
      <View style={scannerStyles.overlay}>
        <BarcodeResultScreen
          dto={status.dto}
          onScanAgain={() => {
            controller.reset();
            setManualInput("");
          }}
          onOpenLocalProduct={onOpenLocalProduct}
          onClose={onClose}
        />
      </View>
    );
  }

  return (
    <View style={scannerStyles.overlay}>
      <View style={scannerStyles.header}>
        <Text style={scannerStyles.title}>Сканирование штрихкода</Text>
        <Pressable accessibilityLabel="Закрыть сканер" onPress={onClose} style={scannerStyles.closeButton}>
          <X size={22} color="#17202c" />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={scannerStyles.body} keyboardShouldPersistTaps="handled">
        <CameraViewport
          onScan={handleCameraScan}
          onPermissionChange={handlePermissionChange}
          disabled={status.kind === "loading"}
        />

        {permission === "denied" ? (
          <View style={scannerStyles.deniedBox}>
            <Text style={scannerStyles.deniedTitle}>Доступ к камере закрыт</Text>
            <Text style={scannerStyles.deniedHint}>Откройте настройки — Камера — SmartFood, чтобы включить сканирование. Пока введите штрихкод руками ниже.</Text>
          </View>
        ) : null}

        <View style={scannerStyles.manualBox}>
          <Text style={scannerStyles.manualLabel}>Ручной ввод</Text>
          <View style={scannerStyles.manualRow}>
            <TextInput
              accessibilityLabel="Введите штрихкод"
              placeholder="EAN-8, UPC-12, EAN-13, ITF-14"
              placeholderTextColor="#8b95a5"
              inputMode="numeric"
              keyboardType="number-pad"
              value={manualInput}
              onChangeText={setManualInput}
              onSubmitEditing={handleManualSubmit}
              style={scannerStyles.manualInput}
            />
            <Pressable
              accessibilityLabel="Найти по штрихкоду"
              onPress={handleManualSubmit}
              style={({ pressed }) => [scannerStyles.manualButton, pressed && scannerStyles.manualButtonPressed]}
            >
              <ScanBarcode size={20} color="#ffffff" />
              <Text style={scannerStyles.manualButtonText}>Найти</Text>
            </Pressable>
          </View>
        </View>

        {status.kind === "loading" ? (
          <View style={scannerStyles.statusBox}>
            <ActivityIndicator color="#25734d" />
            <Text style={scannerStyles.statusText}>Ищем {status.barcode}…</Text>
          </View>
        ) : null}
        {status.kind === "error" ? (
          <View style={scannerStyles.errorBox}>
            <Text style={scannerStyles.errorText}>{status.message}</Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const scannerStyles = StyleSheet.create({
  overlay: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "#f7f9fc" },
  header: {
    minHeight: 56, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8,
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    backgroundColor: "#ffffff", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#d8dee8",
  },
  title: { fontSize: 18, fontWeight: "700", color: "#17202c" },
  closeButton: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  body: { padding: 16, gap: 16, paddingBottom: 32 },
  deniedBox: { padding: 12, borderRadius: 8, backgroundColor: "#fff3e0", borderWidth: 1, borderColor: "#ffcc80" },
  deniedTitle: { fontSize: 14, fontWeight: "700", color: "#8a4a00", marginBottom: 4 },
  deniedHint: { fontSize: 13, color: "#8a4a00", lineHeight: 18 },
  manualBox: { gap: 8 },
  manualLabel: { fontSize: 14, fontWeight: "600", color: "#2b3544" },
  manualRow: { flexDirection: "row", gap: 8 },
  manualInput: {
    flex: 1, minHeight: 48, borderRadius: 8, borderWidth: 1, borderColor: "#d8dee8",
    backgroundColor: "#ffffff", paddingHorizontal: 12, fontSize: 15, color: "#17202c",
  },
  manualButton: {
    minHeight: 48, minWidth: 96, paddingHorizontal: 14, borderRadius: 8,
    backgroundColor: "#1f6d4a", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
  },
  manualButtonPressed: { opacity: 0.85 },
  manualButtonText: { color: "#ffffff", fontWeight: "700" },
  statusBox: { flexDirection: "row", alignItems: "center", gap: 10 },
  statusText: { color: "#667085" },
  errorBox: { padding: 12, borderRadius: 8, backgroundColor: "#fdecea", borderWidth: 1, borderColor: "#f5b7b1" },
  errorText: { color: "#a93226" },
});
