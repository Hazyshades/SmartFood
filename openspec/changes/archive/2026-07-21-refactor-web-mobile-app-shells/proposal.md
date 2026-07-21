## Why

Web and mobile still ship the catalogue demo from monolithic shells
(`apps/web/src/main.tsx`, `apps/mobile/App.tsx`) with duplicated fetch helpers
and query serialization. R1 reproducibility (#10) is in place; without an early
feature-module split and shared transport/query primitives, later catalogue UX
work will keep editing the same monoliths and diverging client logic.

## What Changes

- Split web and mobile presentation into feature modules:
  `catalog`, `filters`, `product-detail`, `api`, and `shared-ui`, without
  changing the visible UX.
- Extract platform-neutral catalogue query building and HTTP transport helpers
  into a shared package so both clients stop reimplementing `URLSearchParams`
  and raw `fetch` wrappers.
- Move loading/error state helpers and domain formatters out of the top-level
  shells so screens compose modules instead of owning every concern.
- Strengthen mobile validation with deterministic navigation/state unit smoke
  (no emulator); keep device/e2e work for later releases.
- Leave the versioned, runtime-validated API client to R2; this change only
  introduces transport/query primitives over the existing HTTP contracts.

## Capabilities

### New Capabilities

- `client-feature-modules`: Web and mobile organize catalogue UI by feature
  boundaries so catalog, filters, product detail, API wiring, and shared UI can
  change independently of a single shell file.
- `platform-neutral-api-transport`: Shared query serialization and HTTP
  transport helpers serve both clients without introducing a versioned
  runtime-validated client yet.

### Modified Capabilities

- None.

## Impact

- `apps/web/src/**` and `apps/mobile/**` module layout; thin entry shells remain.
- `packages/shared` gains transport/query helpers and focused unit tests.
- Mobile Vitest coverage expands to navigation/state smoke used by
  `validate:mobile` / `demo:verify`.
- No API schema, seed, barcode product flow, retailer, ingest, account, or
  visual redesign changes.
