## Why

После #12 повторный импорт идемпотентен, но upsert текущего `ProductOffer` всё ещё перезаписывает цену/наличие без отдельного price trail, а API отдаёт только сырой `observedAt` без интерпретации свежести. Для R2/#13 нужен узкий, сразу видимый кусок trust: история наблюдений + честный freshness signal.

## What Changes

- Добавить append-only `OfferObservation` и писать строку при каждом create/update текущего оффера.
- Сохранить upsert текущего `ProductOffer` по `(productId, cityId, retailerCode)`.
- Добавить в shared DTO `freshness: fresh | stale | unknown`, вычисляемый из `observedAt` и SLO окна.
- Показать freshness/timestamp на web detail offers; не переписывать mobile UX целиком.
- Обновить docs/roadmap под прогресс #13 и очередь OpenSpec.

## Capabilities

### New Capabilities

- `offer-observation-history`: Persist historical price/availability observations alongside the current offer.
- `offer-freshness-signal`: Expose a derived freshness state for current offers in the catalogue API/DTO.

### Modified Capabilities

- `idempotent-catalog-ingestion`: Shared writer also appends offer observations without wipe/deleteMany.

## Impact

- `apps/api/prisma/schema.prisma` + migration
- `apps/api/src/ingestion/*`, `apps/api/src/products/products.service.ts`
- `packages/shared` DTO/helpers
- `apps/web` offer detail display
- `docs/architecture.md`, `docs/roadmap.md`
- Roadmap stage: **R2** (`docs/roadmap.md`)
- Не ломает существующие query routes; поле `freshness` additive.

## Non-goals

- Quality gates / data-health API — остаток `#13`
- Honest confidence rewrite — остаток `#13`
- Полноценная Пятёрочка — `#14`
- `/v1`, SQL pagination/search — `#15`
- Скрытие stale офферов из каталога (только сигнал, не hard filter)

## Tracking

- GitHub Issue: [#13 R2 · Добавить историю офферов, quality gates, freshness и корректный confidence](https://github.com/Hazyshades/SmartFood/issues/13)
- Parent epic: [#3](https://github.com/Hazyshades/SmartFood/issues/3)
- Milestone: [R2 — Trusted data foundation](https://github.com/Hazyshades/SmartFood/milestone/3)
- Scope note: this change covers history + freshness only; gates/confidence remain open on #13
