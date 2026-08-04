## 1. Shared contract

- [x] 1.1 Add `normalizeBarcode(input: string): string | null` in `@smartfood/shared` with unit tests (trim, dashes, non-numeric, invalid length)
- [x] 1.2 Add `BarcodeLookupDto`, `ExternalProductDto`, corresponding zod schemas in `packages/shared/src/api/schemas.ts`
- [x] 1.3 Extend `productEventNames` with `barcode_scan_started`, `barcode_lookup_completed`, `barcode_scan_denied` and props schemas
- [x] 1.4 Add `getBarcodeLookup(barcode: string, cityId?: string)` to `CatalogueClient`

## 2. API endpoint

- [x] 2.1 Update `ProductsController.byBarcode` to accept optional `cityId` query and return `BarcodeLookupDto` (always 200)
- [x] 2.2 In `ProductsService`, add `lookupBarcode({ raw, cityId })`: normalize → local hit → conflict guard → external fallback → none; freshness from best offer
- [x] 2.3 Wire `OpenFoodFactsClient.fetchByBarcode` result into `ExternalProductDto` via `toExternalProduct(payload)` mapper with defensive null handling
- [x] 2.4 Unit tests: normalize/reject invalid, local match (confirmed + likely), conflict short-circuits OFF, external fallback with mocked fetch, both miss

## 3. Mobile scanner and result screens

- [x] 3.1 Add `expo-camera` dependency; iOS `NSCameraUsageDescription` and Android `android.permission.CAMERA` in `app.json`
- [x] 3.2 Extend `catalogue-navigation` with `screen: "scan"` and pure `openScanner` / `closeScanner`; preserve `selectedProductIds`
- [x] 3.3 Add `apps/mobile/src/barcode/BarcodeScannerScreen.tsx`: permission gate, CameraView with `barcodeScannerSettings`, manual input fallback, `useBarcodeDebounce` (1500 ms)
- [x] 3.4 Add `apps/mobile/src/barcode/BarcodeResultScreen.tsx`: provenance label, confidence badge, freshness pill, «Сканировать снова» / «Открыть в каталоге»
- [x] 3.5 Emit analytics: `barcode_scan_started` on each lookup, `barcode_lookup_completed` on response, `barcode_scan_denied` once per session on permission denied
- [x] 3.6 Wire header `Barcode` icon in `CatalogueApp` to open scanner; wrap `catalogue.getBarcodeLookup` in the analytics `wrapCatalogueClient`

## 4. Tests

- [x] 4.1 Unit tests for navigation reducer scan-open/close
- [x] 4.2 Unit tests for `useBarcodeDebounce` (identity dedup, timer expiry)
- [x] 4.3 Unit tests for permission-denied event single-shot
- [x] 4.4 Unit tests for view-model (`resolveResultCopy(dto) -> { title, provenance, confidenceLabel }`)

## 5. Verification and handoff

- [x] 5.1 `npm --workspace @smartfood/shared run test`, `@smartfood/api run test`, `@smartfood/mobile run test` all pass
- [x] 5.2 `openspec validate --change introduce-barcode-lookup --strict`
- [x] 5.3 Roadmap R4 note updated (barcode lookup section); PR links Closes #19, refs #5
