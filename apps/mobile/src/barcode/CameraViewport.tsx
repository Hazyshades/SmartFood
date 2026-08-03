import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

export type CameraPermissionStatus = "undetermined" | "granted" | "denied" | "unavailable";

/**
 * `expo-camera` runtime module shape we depend on. Kept minimal so a missing
 * module (unit tests, older Expo) surfaces as `unavailable` instead of a hard
 * crash. The real `CameraView` component is only rendered when we can prove
 * the native module is present.
 */
interface ExpoCameraModule {
  useCameraPermissions(): [
    { status: "granted" | "denied" | "undetermined" } | null,
    () => Promise<{ status: "granted" | "denied" | "undetermined" }>,
  ];
  CameraView: unknown;
}

let cachedModule: ExpoCameraModule | null = null;
let cameraProbePromise: Promise<ExpoCameraModule | null> | null = null;

async function probeCameraModule(): Promise<ExpoCameraModule | null> {
  // Dynamic-import exception (see `ts-no-dynamic-import`): `expo-camera` is a
  // native module absent from web preview and unit tests. Fail soft with
  // `unavailable` there instead of failing bundle.
  if (cachedModule !== null) {
    return cachedModule;
  }
  if (cameraProbePromise === null) {
    cameraProbePromise = import("expo-camera")
      .then((mod: unknown) => {
        if (isExpoCameraModule(mod)) {
          cachedModule = mod;
          return mod;
        }
        return null;
      })
      .catch(() => null);
  }
  return cameraProbePromise;
}

function isExpoCameraModule(value: unknown): value is ExpoCameraModule {
  if (value === null || typeof value !== "object") {
    return false;
  }
  if (!("useCameraPermissions" in value) || !("CameraView" in value)) {
    return false;
  }
  return typeof value.useCameraPermissions === "function";
}

export interface CameraViewportProps {
  onScan(barcode: string): void;
  onPermissionChange(status: CameraPermissionStatus): void;
  disabled?: boolean;
}

/**
 * Renders the camera viewport when `expo-camera` is available and permission
 * is granted. Otherwise renders an inline explanation and lets the caller
 * show the manual-input fallback. Never blocks the screen: manual input
 * always stays available regardless of camera state.
 */
export function CameraViewport({ onScan, onPermissionChange, disabled }: CameraViewportProps) {
  const [permission, setPermission] = useState<CameraPermissionStatus>("undetermined");
  const [module, setModule] = useState<ExpoCameraModule | null>(null);
  const permissionRef = useRef<CameraPermissionStatus>("undetermined");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const mod = await probeCameraModule();
      if (cancelled) return;
      if (mod === null) {
        setPermission("unavailable");
        return;
      }
      setModule(mod);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (permissionRef.current !== permission) {
      permissionRef.current = permission;
      onPermissionChange(permission);
    }
  }, [permission, onPermissionChange]);

  if (permission === "unavailable" || module === null) {
    return (
      <View style={viewportStyles.placeholder}>
        <Text style={viewportStyles.placeholderTitle}>Камера недоступна</Text>
        <Text style={viewportStyles.placeholderHint}>Введите штрихкод вручную ниже.</Text>
      </View>
    );
  }

  return (
    <CameraPermissionGate
      module={module}
      permission={permission}
      onPermissionChange={setPermission}
      onScan={onScan}
      disabled={disabled}
    />
  );
}

interface CameraPermissionGateProps {
  module: ExpoCameraModule;
  permission: CameraPermissionStatus;
  onPermissionChange(status: CameraPermissionStatus): void;
  onScan(barcode: string): void;
  disabled?: boolean;
}

function CameraPermissionGate({ module, permission, onPermissionChange, onScan, disabled }: CameraPermissionGateProps) {
  const [state, request] = module.useCameraPermissions();

  useEffect(() => {
    if (state?.status === "granted") {
      onPermissionChange("granted");
    } else if (state?.status === "denied") {
      onPermissionChange("denied");
    }
  }, [state?.status, onPermissionChange]);

  if (permission === "granted") {
    return <ActiveCameraView module={module} onScan={onScan} disabled={disabled} />;
  }

  return (
    <View style={viewportStyles.placeholder}>
      <Text style={viewportStyles.placeholderTitle}>
        {permission === "denied" ? "Доступ к камере отклонён" : "Разрешение на камеру"}
      </Text>
      <Text style={viewportStyles.placeholderHint}>
        {permission === "denied"
          ? "Откройте настройки телефона, чтобы разрешить камеру, или введите штрихкод руками."
          : "Нужен доступ к камере, чтобы отсканировать штрихкод."}
      </Text>
      {permission !== "denied" ? (
        <Pressable
          accessibilityLabel="Разрешить доступ к камере"
          style={({ pressed }) => [viewportStyles.button, pressed && viewportStyles.buttonPressed]}
          onPress={async () => {
            const result = await request();
            onPermissionChange(result.status === "granted" ? "granted" : "denied");
          }}
        >
          <Text style={viewportStyles.buttonText}>Разрешить камеру</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

interface ActiveCameraViewProps {
  module: ExpoCameraModule;
  onScan(barcode: string): void;
  disabled?: boolean;
}

function ActiveCameraView({ module, onScan, disabled }: ActiveCameraViewProps) {
  // Structurally-identical unknown from the native module: we validated it
  // above via `isExpoCameraModule`, so the cast is safe at this boundary.
  const CameraViewComponent = module.CameraView as unknown as React.ComponentType<{
    style?: unknown;
    barcodeScannerSettings?: { barcodeTypes: string[] };
    onBarcodeScanned?: (event: { data: string }) => void;
  }>;
  return (
    <View style={viewportStyles.cameraWrapper}>
      <CameraViewComponent
        style={viewportStyles.camera}
        barcodeScannerSettings={{ barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e", "itf14"] }}
        onBarcodeScanned={disabled ? undefined : (event) => onScan(event.data)}
      />
      <View style={viewportStyles.frame} pointerEvents="none" />
    </View>
  );
}

const viewportStyles = StyleSheet.create({
  placeholder: {
    minHeight: 200, padding: 20, borderRadius: 8, borderWidth: 1, borderColor: "#d8dee8",
    backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center", gap: 8,
  },
  placeholderTitle: { fontSize: 16, fontWeight: "700", color: "#17202c" },
  placeholderHint: { fontSize: 13, color: "#667085", textAlign: "center", lineHeight: 18 },
  button: {
    marginTop: 8, minHeight: 44, paddingHorizontal: 14, borderRadius: 8,
    backgroundColor: "#1f6d4a", alignItems: "center", justifyContent: "center",
  },
  buttonPressed: { opacity: 0.85 },
  buttonText: { color: "#ffffff", fontWeight: "700" },
  cameraWrapper: { position: "relative", borderRadius: 8, overflow: "hidden", height: 320, backgroundColor: "#000" },
  camera: { flex: 1 },
  frame: {
    position: "absolute", top: 60, left: 40, right: 40, bottom: 60,
    borderWidth: 2, borderColor: "#ffffff", borderRadius: 8,
  },
});
