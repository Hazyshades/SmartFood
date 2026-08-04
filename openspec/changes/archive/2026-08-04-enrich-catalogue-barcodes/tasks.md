## 1. Prisma schema and migration

- [x] 1.1 Add `barcodeSource String?` and `barcodeConfidence String @default("unknown")` to `Product` model
- [x] 1.2 Generate migration `add-barcode-confidence` and check idempotent behaviour on empty DB
- [x] 1.3 Update seed and ingest paths so `barcodeConfidence` is `"confirmed"` when `barcode` is present (retailer-provided), `"unknown"` otherwise

## 2. Barcode matcher (packages/ingest)

- [x] 2.1 Add `packages/ingest/src/enrichment/barcode-matcher.ts` with pure `matchBarcodeCandidates` and helpers `normalizeName`, `tokenize`, `scoreCandidate`
- [x] 2.2 Add `packages/ingest/src/enrichment/off-searcher.ts` with `OpenFoodFactsSearcher` interface, `FixtureOffSearcher`, and `LiveOffSearcher` (HTTP)
- [x] 2.3 Add fixtures `apps/api/fixtures/off-search/*.json` for tests
- [x] 2.4 Unit tests for matcher: scoring, threshold, delta, ambiguity

## 3. Enrichment CLI

- [x] 3.1 Add `apps/api/prisma/enrich-barcodes.ts` with flags `--dry-run`, `--source live|fixture`, `--limit`, `--retailer`, `--min-score`, `--sleep-ms`
- [x] 3.2 Enrichment loop: pick products with `barcode = null`, query searcher, apply matcher, resolve conflicts, upsert `barcode`/`barcodeSource`/`barcodeConfidence`; do NOT change `canonicalKey`
- [x] 3.3 Conflict resolution: same EAN claimed by two products → both `barcodeConfidence = "conflict"`, `barcode = null`, printed to stdout
- [x] 3.4 npm script `enrich:barcodes` in `apps/api/package.json`
- [x] 3.5 Unit test for CLI arg parsing and conflict resolution using in-memory Prisma mock

## 4. Data-health barcode coverage

- [x] 4.1 Extend `DataHealthRetailerDto` / `DataHealthReportDto` in `packages/shared` with `withBarcode`, `withConfirmedBarcode` (retailer) and `barcodeCoverage`, `confirmedBarcodeCoverage` (overall + retailer)
- [x] 4.2 Extend `DataHealthService.getReport` to include the new counts (Prisma `select { barcode: true, barcodeConfidence: true }`)
- [x] 4.3 Unit test in `data-health.service.spec.ts` for zero-offer safety and confirmed vs likely split

## 5. Verification and handoff

- [x] 5.1 `npm --workspace @smartfood/shared run test`, `@smartfood/ingest run test`, `@smartfood/api run test` all pass offline
- [x] 5.2 `openspec validate --change enrich-catalogue-barcodes --strict`
- [x] 5.3 Roadmap R4 note updated with barcode enrichment; PR links Refs #33, part of #5
