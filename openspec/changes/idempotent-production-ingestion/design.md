## Context

R1 сделал clean-clone demo воспроизводимым: `demo:prepare` → migrate → `prisma/seed.ts` → API/web smoke. Seed уже upsert-ит products/sourceLinks/nutrition, но перед каталогом делает:

```ts
await prisma.rawProductSnapshot.deleteMany({});
await prisma.productOffer.deleteMany({});
```

и затем `productOffer.create(...)` без unique-ключа. `packages/ingest` умеет normalize/adapters, а CLI (`inspect:korotko`) только считает метрики и в БД не пишет. Architecture.md всё ещё говорит, что Prisma seed импортирует observations.

Locked decisions from explore:

1. Seed = thin wrapper: reference data + shared ingest.
2. Current offer key = `(productId, cityId, retailerCode)`.
3. Price/availability history → `#13`, not this change.

## Goals / Non-Goals

**Goals:**

- Один idempotent writer для seed и production-like ingest command.
- `IngestionRun` provenance на каждый импорт.
- Убрать destructive wipe snapshots/offers.
- Unique current offer + upsert semantics.
- Сохранить R1 demo/CI путь (`demo:prepare`, `db:seed`, `demo:verify`).

**Non-Goals:**

- Offer observation history / freshness SLO / quality gates / data-health API (`#13`).
- Full Пятёрочка catalog adapter (`#14`).
- Versioned `/v1` API, runtime response schemas, SQL pagination (`#15`).
- Scraper scheduling, checkpoint/resume, anti-bot metrics.

## Decisions

### Writer lives in `apps/api`, ingest package stays pure

`packages/ingest` остаётся adapter/normalization layer без Prisma dependency. Новый writer/module живёт рядом с Prisma (`apps/api` — например `prisma/ingest-catalog.ts` или `src/ingestion/`), принимает `NormalizedProductInput[]` + run metadata и пишет в БД.

Alternative rejected: тащить `@prisma/client` в `packages/ingest` — смешивает normalize boundary с persistence и усложняет unit tests пакета.

Seed и CLI/command в api workspace оба вызывают этот writer. Root script (`ingest:catalog` или расширение существующих npm scripts) делегирует в api workspace.

### Seed stays the demo entry, but becomes thin

Чтобы не ломать `prisma db seed` / `demo:prepare`:

1. upsert cities, retailers, reference stores, filter presets;
2. `loadNormalizedProducts(createDefaultAdapters(dataRoot), city)`;
3. `ingestCatalog(products, { trigger: "seed", dataRoot })`.

Отдельная ingest-команда делает шаг 2–3 (и при необходимости проверяет, что reference data уже есть), для повторных импортов без полного seed.

### `IngestionRun` model

Minimal fields for `#12`:

- `id`, `startedAt`, `finishedAt?`
- `status`: `running | succeeded | failed`
- `trigger`: `seed | cli | ...`
- `dataRoot` / source descriptor (string)
- `cityId` (initial scope is one city per run, matching current seed)
- summary counters: `productsUpserted`, `offersUpserted`, `snapshotsCreated`, `errorMessage?`

`RawProductSnapshot` and `ProductOffer` get optional/required `ingestionRunId` FK so a run can explain what it wrote. Full historical offer timeline is still `#13`; here the FK is provenance, not a price-history API.

### Current offer uniqueness

Add `@@unique([productId, cityId, retailerCode])` on `ProductOffer`. Upsert updates price/availability/observedAt/reference store fields.

Migration concern: existing DB may already contain duplicate offers from previous seeds. Demo path usually uses disposable volume; migration MUST either:

- dedupe keeping the newest `observedAt` before applying the unique constraint, or
- document that local volumes need recreate (`docker compose down --volumes`) for this schema cutover.

Prefer a SQL pre-step in the migration that dedupes, so `demo:prepare` on an already-seeded volume still works.

### Snapshots are append-only per run

No table-wide delete. Each imported observation creates a new `RawProductSnapshot` row linked to the run. This may grow quickly; retention policy is `#13`/`#5` ops, not `#12`.

Flags keep per-product replace (`deleteMany` where productId + `createMany`) because `@@unique([productId, flagKey])` already defines current flag state and `#12` does not introduce flag history.

### Barcode / canonicalKey collisions

Keep existing upsert-by-`canonicalKey` and `barcode @unique` behavior. If a conflict surfaces, fail the run with a clear error rather than silently merging across retailers in `#12`. Cross-retailer identity resolution can be revisited with `#14`.

## Risks / Trade-offs

- [Duplicate offers block unique migration] → Dedupe in migration or require volume reset; verify on seeded local DB.
- [Append-only snapshots grow fast] → Accept for `#12`; retention/quality gates in `#13`.
- [Seed + CLI drift] → One writer module; seed only handles reference data.
- [Prisma in api vs package boundary] → Keep ingest package Prisma-free; accept that persistence tests live under api.
- [Windows path / SMARTFOOD_DATA_ROOT] → Reuse existing R0 resolver contract; do not reintroduce CWD-relative roots.

## Migration Plan

1. Add Prisma models/constraints + migration with dedupe pre-step.
2. Implement shared writer + `IngestionRun` lifecycle.
3. Refactor `seed.ts` to thin wrapper; add ingest CLI/npm script.
4. Update architecture/local-demo docs for the split.
5. Offline verification: unit tests for upsert/idempotency; `demo:prepare` twice on same DB without offer duplication; `demo:verify` still green.
6. Rollback: revert migration/code; destructive seed behavior returns only if intentionally restored.

## Open Questions

- Exact npm script name (`ingest:catalog` vs `db:ingest`) — default to `ingest:catalog` unless apply phase prefers consistency with `db:*`.
- Whether `IngestionRun.cityId` should become multi-city later — out of scope; current seed imports one city context.
