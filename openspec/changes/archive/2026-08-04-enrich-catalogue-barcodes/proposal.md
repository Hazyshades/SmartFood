## Why

Каталог SmartFood собран из Kuper/Пятёрочки; ни один источник не отдаёт EAN. `Product.canonicalKey` использует `barcode:<EAN>` как основной кросс-ритейлерный ключ, поэтому сейчас он не срабатывает ни для одного товара, а сценарий R4 «scan → `/products/by-barcode` → fallback Open Food Facts» никогда не находит наш товар с ценой (только внешний OFF без цен). Барьер входит в milestone R4 (#5) как блокер.

## What Changes

- Расширить модель `Product` полями `barcodeSource` (`retailer` | `openfoodfacts` | `null`) и `barcodeConfidence` (`confirmed` | `likely` | `unknown` | `conflict`), сохранить canonicalKey, миграция без потери данных.
- Ввести чистую матч-функцию `matchBarcodeCandidates(product, candidates)`: нормализация имени/бренда/пакета, взвешенный Jaccard, приоритет ближайшего кандидата с минимальной дельтой; вернёт `{ barcode, confidence: "likely" }` или `null`.
- Скрипт `apps/api/prisma/enrich-barcodes.ts` — bulk-обогащение из локального fixture-снимка Open Food Facts (`fixtures/off-search/*.json`) с `--dry-run`, `--limit`, `--retailer`, `--min-score`; поддерживает как fixture (offline тесты), так и live-запрос (`search.pl` API) через pluggable `OpenFoodFactsSearcher`.
- Продлить `DataHealthReportDto`: `overall.barcodeCoverage`, `overall.confirmedBarcodeCoverage`; per-retailer `withBarcode`, `withConfirmedBarcode`.
- Ingest: сохранить существующую логику `barcode:<EAN>` для canonicalKey; если продукт получил EAN уже после первичного upsert, не менять canonicalKey (иначе история цен потеряется), только заполнить `barcode`/`barcodeSource`/`barcodeConfidence`.
- Конфликт EAN: если один и тот же EAN претендует на два разных `Product.id`, обоим установить `barcodeConfidence: "conflict"` и `barcode: null` (fresh scan потом всё равно найдёт правильного через explicit override).

## Capabilities

### New Capabilities

- `catalogue-barcode-enrichment`: продукт получает EAN с явной моделью доверия из внешнего источника; конфликты разрешаются без сливания разных товаров.
- `data-health-barcode-coverage`: `/v1/data-health` возвращает barcode coverage — как общую, так и per-retailer.

### Modified Capabilities

Нет: `ingestion-fixture-contract`, `catalogue-usage-events` и `mobile-catalogue-beta` не меняются.

## Impact

- `apps/api/prisma/schema.prisma`: 1 миграция — добавить `barcodeSource`, `barcodeConfidence`.
- `apps/api/prisma/enrich-barcodes.ts`: новый CLI.
- `apps/api/src/data-health/`: расширить агрегатор.
- `packages/ingest/src/enrichment/`: новый модуль `barcode-matcher.ts` + тесты (чистые, без сети).
- `packages/shared/src/index.ts`: расширение `DataHealthRetailerDto`/`DataHealthReportDto`.
- Roadmap stage: **R4**. Refs [#33](https://github.com/Hazyshades/2SmartFood/issues/33); part of [#5](https://github.com/Hazyshades/SmartFood/issues/5).

## Non-goals

- Ручная разметка топ-N товаров (может быть в отдельном инструменте позже).
- Полноценный периодический пересбор EAN и планировщик (R5 observability).
- OCR по фото упаковки, Data Matrix / Честный ЗНАК.
- Замена canonicalKey с `barcode:<EAN>` на что-то новое.
