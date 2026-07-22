## Why

Пятёрочка формально есть в seed/UI, но `PyaterochkaSampleAdapter` читает один `product_result.json` и отдаёт 0..1 оффер. Критерий R2 «два работающих ритейлера» не выполнен: сравнение и фильтры выглядят как multi-retailer, а второй источник — demo-sample. После #12/#13 pipeline (upsert, history, freshness, gates) готов принимать полноценный каталог — нужен слой сбора/адаптера.

## What Changes

- Заменить sample-адаптер на catalog adapter, читающий multi-product выгрузку Пятёрочки (fixture-first, по паттерну `Korotko/out`).
- Зафиксировать layout `pyaterochka/out/**` (или эквивалент) с reference store (`sap_code` / `35XY`), timestamp и наличием.
- Добавить/расширить producer path для воспроизводимой выгрузки каталога (categories → listing → details), не делая live API обязательным для seed/CI.
- Подключить новый адаптер в `createDefaultAdapters` / default ingest; sample оставить только как legacy/compat или убрать из default path.
- Добавить checked-in integration fixtures (неполный, но многотоварный набор) и тесты adapter → normalize → ingest.
- Обновить docs (`architecture`, `local-demo`, `roadmap`) и закрыть критерии #14.

## Capabilities

### New Capabilities

- `pyaterochka-catalog-ingestion`: TypeScript catalog adapter читает multi-product Пятёрочка export, нормализует офферы с reference store/timestamp/availability и участвует в default ingest.
- `pyaterochka-catalog-export`: Producer tooling пишет воспроизводимую каталожную выгрузку в канонический layout под data-root (не single-PLU sample).

### Modified Capabilities

- `ingestion-fixture-contract`: канонический consumer path для Пятёрочки смещается с одиночного `product_result.json` на catalog export layout; sample path остаётся опциональным/legacy, не default для «второго ритейлера».

## Impact

- `packages/ingest` adapters, `getDefaultSourcePaths`, `createDefaultAdapters`, tests
- `pyaterochka/` scraper/export entrypoints и path contract
- `apps/api` seed/default ingest wiring (без смены HTTP DTO контрактов клиентов)
- checked-in fixtures under `pyaterochka/` (compact multi-product set)
- `docs/architecture.md`, `docs/local-demo.md`, `docs/roadmap.md`
- Roadmap stage: **R2 — Trusted data foundation** (`docs/roadmap.md`)

## Non-goals

- Live-only ingest в seed/CI (offline fixtures обязательны)
- Глубокий cross-retailer identity merge (barcode/fuzzy «тот же товар, что METRO») сверх стабильного `sourceProductId`/PLU и категорий
- Production schedule/cron, anti-bot metrics dashboard — R5 / отдельный change
- Versioned `/v1` + SQL pagination/search — `#15`
- Магнит / ВкусВилл / Дикси как реальные источники

## Tracking

- GitHub Issue: [#14 R2 · Подключить полноценный каталог Пятёрочки как второй источник](https://github.com/Hazyshades/SmartFood/issues/14)
- Parent epic: [#3](https://github.com/Hazyshades/SmartFood/issues/3)
- Milestone: [R2 — Trusted data foundation](https://github.com/Hazyshades/SmartFood/milestone/3)
- Depends on closed: [#12](https://github.com/Hazyshades/SmartFood/issues/12), [#13](https://github.com/Hazyshades/SmartFood/issues/13)
