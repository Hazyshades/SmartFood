## Context

`/products/by-barcode/:barcode` уже подключён к `ProductsService.findByBarcode`, использует `Product.barcode @unique`. `OpenFoodFactsClient` уже есть, но нигде не используется. `CatalogueApp` содержит иконку сканера в header без обработчика. Expo 55 поддерживает `expo-camera` (BarCodeScanner deprecated с SDK 51). Web клиент barcode не использует и не должен.

## Decisions

### D1. Ответ — единый DTO, а не HTTP status для дифференциации

`match` в теле ответа заменяет 404: не найдено — тот же 200 с `match: "none"`, чтобы клиент не парсил статусы. Единственный не-200 — 400 при `reason: "invalid-barcode"` вернём как 200 тоже, но с явным `reason`. Это упрощает клиент и позволяет добавить `confidence`/`freshness` в одну модель.

Причина: старый 404 не различал «не поддерживаемый формат», «не в каталоге», «OFF тоже пуст» — вся семантика жалась в текст ошибки.

### D2. Нормализация — чистая функция в shared

`normalizeBarcode(input: string): string | null` — trim, `replace(/[\s-]/g, "")`, `if (!/^\d{8}|\d{12,14}$/.test(x)) return null`. Тестируется offline; API и mobile используют один и тот же util (mobile может валидировать до запроса).

### D3. Fallback последовательный, не параллельный

Local (Prisma) → miss → OFF. Причины:
- OFF медленный (~500 мс), лишняя нагрузка на каждый local hit не нужна;
- разные confidence: local `confirmed`/`likely` (из #33), external всегда `likely` (мы не верим OFF слепо).
- если local `barcodeConfidence === "conflict"` — не сваливаемся в OFF, возвращаем `match: "none", reason: "conflict"` с идентификаторами конфликтующих `Product.id` (пользователь получит «неоднозначный результат», не «неверный»).

### D4. External DTO — минимальный, без offers

`ExternalProductDto`: `{ source: "openfoodfacts", barcode, name, brand, imageUrl?, ingredientsText?, nutritionPer100g?, sourceUrl }`. Никаких `offers[]`: OFF цен не знает, а показывать пустой оффер = врать. UI явно скажет «Локальных цен нет».

### D5. Mobile scanner — expo-camera с permission-first UX

Порядок:
1. Открываем `BarcodeScannerScreen`.
2. Если permission не запрашивался — `requestCameraPermission()`; если denied — показать fallback с manual input и ссылкой на настройки; трекать `barcode_scan_denied`.
3. При granted — CameraView с `barcodeScannerSettings={{ barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e"] }}`.
4. `onBarcodeScanned` debounced: игнорируем повтор того же кода в течение 1500 мс.
5. При каждом успешном скане — `analytics.track("barcode_scan_started", { source: "camera" })`, затем `catalogue.barcodeLookup(code)`, затем `barcode_lookup_completed`.
6. Result-экран overlay поверх сканера, «Сканировать снова» возвращает камеру.

### D6. Ручной ввод как first-class

Не все Expo Go окружения дают камеру (веб-preview, симулятор без камеры). Manual input работает всегда: `TextInput` + «Найти» кнопка, тот же debounce, тот же lookup, `barcode_scan_started({ source: "manual" })`. Test harness использует manual mode.

### D7. Аналитика — новый словарь в shared events

`productEventNames` расширяется: `barcode_scan_started`, `barcode_lookup_completed`, `barcode_scan_denied`. Props: скалярные, без PII (сам EAN не логируем — потенциально идентифицирует товар пользователя и покупки).

## Tradeoffs / Risks

- `match: "none"` вместо 404: web/curl-инспекция станет менее интуитивной, но клиент упрощается. Плюс: мы можем в дальнейшем добавить `match: "ambiguous"` без ломки контрактов.
- Не логируем сам EAN → сложнее дебажить проблемные штрихкоды в prod. Можно логировать первые 4 цифры (префикс GS1) — future улучшение (#33+).
- `expo-camera` — нативный модуль, в тестах не подгружается. Тесты покрывают чистую логику: normalizeBarcode, wrapCatalogueClient debounce, reducer.

## Non-goals

- Web-версия скана (нет reader.js/QuaggaJS).
- Кросс-магазинное сравнение по EAN в отдельном экране (уже в детали товара через product.id).
- Оффлайн-кеш сканов (R5 observability + storage-политика).

## Windows / scrapers

Не затрагиваются: чисто API + mobile.
