## 1. Fixture layout and path contract

- [x] 1.1 Define `pyaterochka/out` layout (`manifest.json` + `<category-slug>/*.json` batches) and document field expectations for adapter-compatible product envelopes
- [x] 1.2 Update `getDefaultSourcePaths` / docs helpers to resolve `pyaterochkaOut` → `<data-root>/pyaterochka/out` instead of defaulting ingest to `product_result.json`
- [x] 1.3 Add compact checked-in fixtures: ≥2 categories, ≥5 distinct PLUs, explicit `sap_code` `35XY`, timestamps and availability examples

## 2. Catalog adapter

- [x] 2.1 Implement `PyaterochkaCatalogAdapter` that walks `pyaterochka/out`, merges duplicate PLUs, and reuses existing 5ka normalization helpers
- [x] 2.2 Propagate `referenceStoreCode` from manifest/product `sap_code`, map availability, and keep string PLU as `sourceProductId`
- [x] 2.3 Wire catalog adapter into `createDefaultAdapters`; keep `PyaterochkaSampleAdapter` only if still useful for isolated legacy tests, not as default ingest source
- [x] 2.4 Add/adjust offline ingest package tests for multi-product listing, PLU merge, store/availability mapping, and default path resolution

## 3. Catalog export producer

- [x] 3.1 Add `pyaterochka/fetch_catalog.py` (or equivalent CLI) that exports category tree + product details into `pyaterochka/out` via `smartfood_paths` (no CWD-relative defaults)
- [x] 3.2 Require/accept explicit `--sap-code` (and data-root options); write manifest with store/timestamp/source metadata
- [x] 3.3 Persist checkpoint/resume state under user runtime dir for `pyaterochka`, not in Git
- [x] 3.4 Keep `fetch_product.py` as single-PLU utility; update its docs/help so canonical ingest input is `out/`, not the sample file
- [x] 3.5 Extend foundation/path smoke coverage for the new catalog entrypoint defaults

## 4. Demo / API wiring and docs

- [x] 4.1 Ensure seed/default ingest loads multiple Пятёрочка offers from fixtures alongside METRO without code changes to the shared writer
- [x] 4.2 Verify retailers filter / product detail can show Пятёрочка as a real second source on demo data (manual or existing smoke path)
- [x] 4.3 Update `docs/architecture.md`, `docs/local-demo.md`, and `docs/roadmap.md` for catalog export path and #14 progress
- [x] 4.4 Note **BREAKING** default path change for operators who only provided `product_result.json` under `SMARTFOOD_DATA_ROOT`

## 5. Verification

- [x] 5.1 Run offline unit/foundation checks covering ingest adapter tests and scraper path smoke
- [x] 5.2 Run `npm run test:unit` (or project-equivalent) for affected packages
- [x] 5.3 Spot-check `openspec validate add-pyaterochka-catalog-ingestion --type change` (or current validate command) before implement/PR
