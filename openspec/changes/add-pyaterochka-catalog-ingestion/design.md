## Context

После #12/#13 default ingest уже идемпотентен: adapters → NormalizedProductInput[] → ingestCatalog с IngestionRun, upsert оффера, OfferObservation, quality gates и freshness. Узкое место — источник Пятёрочки:

- producer: `pyaterochka/fetch_product.py` тянет **один** PLU через Playwright + store SAP;
- consumer: `PyaterochkaSampleAdapter` читает один `pyaterochka/product_result.json` и возвращает 0..1 item;
- seed знает ReferenceStore `pyaterochka/35XY`, но `defaultCatalogCity.referenceStoreCode` = `moscow-reference`, а sample предпочитает `sap_code` из файла;
- METRO уже работает как directory export (`Korotko/out/**` → `KuperKorotkoAdapter`).

Locked explore decisions:

1. Fixture-first / hybrid: scrapers пишут offline export → adapter читает диск → существующий ingest.
2. Live 5ka API не обязателен для seed/CI.
3. Глубокий cross-retailer identity merge — вне scope; стабильный PLU/`sourceProductId` достаточен.
4. Checkpoint/resume нужен producer-у настолько, насколько без него нельзя собрать воспроизводимый dump; полный ops schedule — не этот change.

## Goals / Non-Goals

**Goals:**

- Канонический multi-product layout Пятёрочки под data-root.
- Catalog adapter в default adapters вместо sample.
- Reference store / timestamp / availability проходят в normalize → DB → UI/filters.
- Compact checked-in fixtures (≥ нескольких товаров, >1 категории) для offline tests/demo.
- Producer path (CLI) умеет собирать/дополнять catalog export с явным SAP/store context.
- Docs отражают «два реальных ритейлера», а не sample.

**Non-Goals:**

- Обязательный live network в `db:seed` / CI.
- Fuzzy/barcode merge Пятёрочка↔METRO в один canonical product.
- Production cron, anti-bot dashboard, retention policy.
- `/v1` client + SQL pagination (#15).
- Реальные адаптеры Магнит/ВкусВилл/Дикси.

## Decisions

### 1. Mirror Korotko: directory export, not single file

Канонический consumer path:

```text
<data-root>/pyaterochka/out/
  manifest.json          # sap_code, cityId, fetchedAt, source
  <category-slug>/*.json # category batches
```

Каждый batch JSON:

- `source` / `fetched_at` / `sap_code`
- `category` { id, name, slug? }
- `products`: массив detail-envelope в форме, совместимой с текущим sample
  (`status`, `payload`, `sap_code`, `source_page_url`, …)

`getDefaultSourcePaths` добавляет `pyaterochkaOut`; default adapter читает **директорию**, не `product_result.json`.

Alternative rejected: раздувать один `product_result.json` до гигантского массива — хуже diff/partial update и не совпадает с успешным Korotko-паттерном.

### 2. Replace sample in default path; keep single-PLU tool as producer utility

- `createDefaultAdapters` → `PyaterochkaCatalogAdapter(pyaterochkaOut)`.
- `fetch_product.py` остаётся для ad-hoc одного PLU / отладки anti-bot; default output может остаться `product_result.json`, но **ingest больше не зависит** от него.
- Новый `fetch_catalog.py` (или расширение CLI) пишет в `pyaterochka/out` с checkpoint в user runtime dir (`LOCALAPPDATA/SmartFood/pyaterochka`), не в Git.

Alternative rejected: live adapter внутри TypeScript ingest во время seed — ломает reproducible demo и тянет camoufox/Playwright в critical path.

### 3. Identity and store contract

- `sourceProductId` = string PLU (как сейчас).
- `referenceStoreCode` = `sap_code` из manifest/product envelope, иначе city/reference store; seed остаётся на `35XY` как Moscow reference.
- `defaultCatalogCity` для Пятёрочки должен согласовываться с SAP/`35XY` (либо adapter игнорирует generic `moscow-reference` когда export несёт sap_code — предпочтительно явный sap в fixtures).
- Категории: сохранять source category id/name в normalize/source links по существующим полям; не строить отдельную taxonomy DB в этом change.
- Cross-retailer: отдельные product rows per retailer source link; no forced merge.

### 4. Checked-in fixtures are intentionally small

В репозитории держим урезанный `pyaterochka/out` (порядок: единицы–десятки товаров, ≥2 категории), достаточный для:

- adapter unit tests;
- seed/demo показа второго ритейлера в фильтрах;
- quality/coverage сигналов без гигантского Git blob.

Полный dump живёт вне Git через `SMARTFOOD_DATA_ROOT`, как большие Korotko выгрузки.

### 5. Reuse normalization + existing writer

Не трогаем `ingestCatalog` / gates / freshness. Catalog adapter переиспользует `nutritionFrom5kaNutrients`, `buildNormalizedProduct`, availability mapping. Новые тесты — adapter listing/merge + path contract + один ingest smoke на fixtures.

### 6. Windows / path portability

Все новые Python entrypoints идут через `smartfood_paths.resolve_data_root` / `resolve_data_path`. Никаких CWD-relative defaults. Case-sensitive CI должен находить `pyaterochka/out` так же, как `Korotko/out`.

## Risks / Trade-offs

- [Anti-bot / SAP selection блокирует полный dump] → Fixture-first: CI не зависит от live; producer поддерживает resume + explicit `--sap-code`.
- [Sample → catalog path break для внешних скриптов] → Документировать migration; single-file tool остаётся, но default ingest path меняется (**BREAKING** для тех, кто клал только `product_result.json` в data-root).
- [Разный store context metro vs 5ka] → Manifest/sap_code обязателен в export; data-health уже режет по retailer.
- [Git size] → Compact fixtures only; full export via `SMARTFOOD_DATA_ROOT`.
- [Issue #14 mentions identity for comparison] → Минимально: стабильный PLU + категории + offers в одном городе; deep matching отложен.

## Migration Plan

1. Добавить layout + compact fixtures + catalog adapter + path wiring.
2. Переключить default adapters; обновить tests, ранее ожидавшие sample path.
3. Добавить catalog export CLI с checkpoint в runtime dir.
4. Обновить docs/roadmap; прогнать unit + foundation/demo checks.
5. Rollback: вернуть sample adapter в `createDefaultAdapters` и path к `product_result.json` (fixtures catalog можно оставить).

## Open Questions

- Нужен ли temporary dual-read (`out/` **или** legacy `product_result.json`) на один релиз, или жёсткий cutover сразу? Рекомендация: жёсткий cutover default path + явная docs note (меньше ветвлений).
- Минимальный размер checked-in catalog (N products / M categories) для acceptance #14 — зафиксировать в tasks (предложение: ≥5 products, ≥2 categories).
