## 1. Shared transport and query primitives

- [x] 1.1 Add platform-neutral `buildProductQuery` and JSON GET transport helpers to `@smartfood/shared`, exporting them from the package entrypoint.
- [x] 1.2 Cover query encoding and transport success/failure behaviour with focused shared package unit tests.

## 2. Web feature-module split

- [x] 2.1 Create web feature modules for `api`, `catalog`, `filters`, `product-detail`, and `shared-ui`, moving existing presentation and helpers without UX changes.
- [x] 2.2 Reduce `apps/web/src/main.tsx` to a thin composition shell that wires the modules and shared transport.

## 3. Mobile feature-module split and navigation smoke

- [x] 3.1 Create matching mobile feature modules and switch `App.tsx` to a thin composition shell using the shared transport/query helpers.
- [x] 3.2 Extract a pure mobile navigation/state helper and add Vitest coverage for catalogue ↔ product-detail transitions without an emulator.

## 4. Verification

- [x] 4.1 Run shared/web/mobile unit checks and TypeScript builds affected by the refactor.
- [x] 4.2 Confirm existing web Playwright smoke discovery still finds the catalogue/detail selectors and document any client-module follow-ups left for R2/R3.

## Follow-ups (out of scope here)

- R2: versioned runtime-validated API client / response schema parsing.
- R3+: emulator/device e2e beyond Playwright web smoke (`product-card` / `product-detail` selectors preserved).
- Later: shared design tokens / cross-platform UI kit; barcode scanner flow.
