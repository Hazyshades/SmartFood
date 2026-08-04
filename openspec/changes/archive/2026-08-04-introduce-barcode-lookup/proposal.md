## Why

Milestone R4 (#5, задача #19): пользователь у полки хочет отсканировать штрихкод и получить осмысленный ответ, а не общий результат без источника. Сейчас `/products/by-barcode/:barcode` возвращает `ProductDetailDto` или `NotFound`, а fallback в Open Food Facts отсутствует; на mobile нет ни камеры, ни result-экрана. После `enrich-catalogue-barcodes` каталог получает EAN, и путь «scan → local → OFF fallback» становится реализуемым.

## What Changes

- API: заменить `/v1/products/by-barcode/:barcode` на source-aware ответ `BarcodeLookupDto`, содержащий `match ("local" | "external" | "none")`, `confidence`, `barcode`, `normalizedBarcode`, `freshness`, `product?`, `externalProduct?`, `reason?`.
- Нормализация ввода: обрезать пробелы, убрать нецифры, валидировать длину 8/12/13/14; ошибка нормализации — `match: "none", reason: "invalid-barcode"`.
- Fallback: если в БД нет, вызвать `OpenFoodFactsClient.fetchByBarcode`; при успешном ответе вернуть `match: "external"`, `confidence: "likely"` и минимальный external DTO (name, brand, imageUrl, ingredientsText, nutrition subset, `sourceUrl`).
- Mobile: `expo-camera`-based `BarcodeScannerScreen` c permission flow, ручным вводом, debounce (400 мс, ре-скан того же кода игнорируется), `BarcodeResultScreen` с явной пометкой источника, confidence и freshness; кнопка «сохранить в список» — граничная поверхность для #20.
- Аналитика: `barcode_scan_started(source: "camera" | "manual")`, `barcode_lookup_completed({ match, confidence, source: "local" | "external" | "none" })`, `barcode_scan_denied(reason: "permission" | "unavailable")`.

## Capabilities

### New Capabilities

- `barcode-lookup`: source-aware endpoint возвращает осмысленное совпадение с confidence, а не голый `ProductDetailDto` или 404.
- `mobile-barcode-scanning`: mobile умеет отсканировать EAN, обработать permission-flow и показать пользователю провенанс совпадения.

### Modified Capabilities

- `mobile-catalogue-beta`: расширяется третьим экраном сканера, доступ через существующую `Barcode` иконку в шапке.

## Impact

- `apps/api/src/products/products.controller.ts`, `products.service.ts`: новый DTO, нормализация, fallback.
- `apps/api/src/external/open-food-facts.client.ts`: DTO-маппер, тесты с mock fetch.
- `packages/shared/src/index.ts`: `BarcodeLookupDto`, `ExternalProductDto`, `BarcodeLookupSchema`, `normalizeBarcode` util, событие `barcode_*` в events dictionary.
- `packages/shared/src/api/catalogue-client.ts`: новый метод `getBarcodeLookup(barcode)`.
- `apps/mobile/`: новый `src/barcode/` (Scanner + Result), navigation state screen `"scan"`.
- `apps/mobile/package.json`: `expo-camera` dependency.
- `apps/mobile/app.json`: iOS `NSCameraUsageDescription`, Android permission.
- Roadmap stage: **R4**. Refs [#19](https://github.com/Hazyshades/SmartFood/issues/19); part of [#5](https://github.com/Hazyshades/SmartFood/issues/5).

## Non-goals

- Data Matrix / Честный ЗНАК / OCR (не входит в R4).
- Полный оффлайн-режим сканирования (нужен API).
- Персистентное сохранение отсканированных товаров — сделает `mobile-local-preferences-and-lists`.
- Замена или расширение web-клиента (barcode-flow только на mobile).
