# barcode-lookup Specification

## Purpose
TBD - created by archiving change introduce-barcode-lookup. Update Purpose after archive.
## Requirements
### Requirement: Barcode lookup returns a source-aware DTO

`GET /v1/products/by-barcode/:barcode` SHALL всегда возвращать `200 OK` с телом `BarcodeLookupDto`, содержащим `barcode`, `normalizedBarcode`, `match` (`"local" | "external" | "none"`), `confidence` (`ConfidenceState`), опционально `product` (при `match = "local"`), опционально `externalProduct` (при `match = "external"`) и опционально `reason` (`"invalid-barcode" | "not-found" | "conflict"`).

#### Scenario: Local match wins over external
- **WHEN** в БД есть `Product.barcode = "4600000000001"`
- **THEN** ответ содержит `match = "local"`, `product` = `ProductDetailDto`, `confidence` из `Product.barcodeConfidence`, а `OpenFoodFactsClient.fetchByBarcode` **не вызывается**

#### Scenario: External fallback when local misses
- **WHEN** в БД нет продукта с этим EAN, но OFF возвращает объект
- **THEN** ответ содержит `match = "external"`, `externalProduct` с `source = "openfoodfacts"`, `confidence = "likely"`, `product` отсутствует

#### Scenario: Both miss
- **WHEN** ни локальная БД, ни OFF ничего не отдают
- **THEN** ответ содержит `match = "none"`, `reason = "not-found"`, `confidence = "unknown"`

#### Scenario: Conflict does not silently pick a random product
- **WHEN** локальный продукт с этим EAN имеет `barcodeConfidence = "conflict"`
- **THEN** ответ содержит `match = "none"`, `reason = "conflict"`, `confidence = "conflict"`, и `OpenFoodFactsClient` **не вызывается**

### Requirement: Invalid barcodes never reach external lookups

Функция `normalizeBarcode(input)` в `@smartfood/shared` SHALL trim/strip whitespace и dashes, оставить только цифры, вернуть либо строку длиной 8, 12, 13 или 14 цифр, либо `null`. Endpoint SHALL сразу возвращать `match = "none", reason = "invalid-barcode"` для `null`-нормализации без вызова БД или OFF.

#### Scenario: Non-numeric input is rejected
- **WHEN** запрос `GET /v1/products/by-barcode/ABC-123`
- **THEN** ответ `match = "none", reason = "invalid-barcode"`, БД и OFF не запрашиваются

#### Scenario: Padded whitespace normalizes to 13-digit EAN
- **WHEN** запрос `GET /v1/products/by-barcode/%20 4600000000001 %20` (URL-encoded whitespace)
- **THEN** `normalizedBarcode = "4600000000001"` и запрос идёт в БД

### Requirement: Barcode result freshness reflects underlying offer

`BarcodeLookupDto` при `match = "local"` SHALL включать `freshness` (`FreshnessState`) от лучшего оффера в контексте `cityId` (query param, default `moscow`). При `match = "external"` `freshness = "unknown"` — офферов нет. При `match = "none"` `freshness = "unknown"`.

#### Scenario: Stale offer surfaces in barcode result
- **WHEN** лучший локальный оффер имеет `resolveOfferFreshness = "stale"`
- **THEN** ответ содержит `freshness = "stale"`, что позволяет UI явно показать «данные устарели»

