## Why

Локальный demo и «production» импорт сейчас — один `prisma/seed.ts`, который перед загрузкой делает `deleteMany` по `RawProductSnapshot` и `ProductOffer`. Повторный запуск стирает наблюдения и не хранит provenance. Для R2 это блокер: без идемпотентного upsert нельзя строить историю, freshness и второй ритейлер.

## What Changes

- Вынести запись каталога из destructive seed-логики в общий idempotent ingestion pipeline.
- Оставить seed thin wrapper: reference data (cities, retailers, stores, presets) + вызов того же ingest на fixtures для demo/CI.
- Ввести `IngestionRun` и привязать импорт к источнику, времени и результату запуска.
- Сделать upsert текущего оффера по ключу `(productId, cityId, retailerCode)`; убрать массовые wipe snapshots/offers из сценария обновления.
- Добавить CLI/команду импорта, пригодную и для fixtures, и для внешней выгрузки через `SMARTFOOD_DATA_ROOT`.

## Capabilities

### New Capabilities

- `idempotent-catalog-ingestion`: Production-grade импорт каталога идемпотентен, имеет run provenance и не уничтожает текущие наблюдения wipe-ом.

### Modified Capabilities

- `ingestion-fixture-contract`: Demo/CI seed больше не является единственным путём записи каталога; fixture contract сохраняется, но вызывается через общий ingest writer.
- `reproducible-local-demo`: `demo:prepare` / `db:seed` продолжают поднимать каталог, но через thin seed → idempotent ingest, без destructive wipe.

## Impact

- `apps/api/prisma/schema.prisma`, migrations, `seed.ts`
- `packages/ingest` (writer/CLI; сейчас CLI только inspect)
- `docs/architecture.md`, при необходимости `docs/local-demo.md`
- Не ломает HTTP API контракты клиентов в этом change
- Roadmap stage: **R2 — Trusted data foundation** (`docs/roadmap.md`)

## Non-goals

- История цен/наличия, quality gates, freshness SLO и data-health API — `#13`
- Полноценный каталог Пятёрочки вместо sample — `#14`
- `/v1`, runtime DTO validation, SQL pagination/search — `#15`
- Переписывание scrapers или anti-bot scheduling

## Tracking

- GitHub Issue: [#12 R2 · Вынести production ingestion из Prisma seed и сделать импорт идемпотентным](https://github.com/Hazyshades/SmartFood/issues/12)
- Parent epic: [#3](https://github.com/Hazyshades/SmartFood/issues/3)
- Milestone: [R2 — Trusted data foundation](https://github.com/Hazyshades/SmartFood/milestone/3)
- Depends on closed: [#10](https://github.com/Hazyshades/SmartFood/issues/10)
