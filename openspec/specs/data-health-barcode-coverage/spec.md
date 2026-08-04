# data-health-barcode-coverage Specification

## Purpose
TBD - created by archiving change enrich-catalogue-barcodes. Update Purpose after archive.
## Requirements
### Requirement: Data-health reports barcode coverage per city and per retailer

`GET /v1/data-health?cityId=<id>` SHALL включать в `overall` поля `barcodeCoverage`, `confirmedBarcodeCoverage` и в каждом элементе `retailers[]` — `barcodeCoverage`, `confirmedBarcodeCoverage`. Coverage считается как доля офферов, чей продукт имеет непустой `barcode` (или, для `confirmed*`, ещё и `barcodeConfidence === "confirmed"`).

#### Scenario: Report includes overall barcode coverage
- **WHEN** клиент запрашивает `GET /v1/data-health?cityId=moscow`
- **THEN** ответ содержит `overall.barcodeCoverage` — число в `[0, 1]`, равное `offersWithBarcodeProduct / totalOffers`

#### Scenario: Per-retailer confirmed coverage is separate
- **WHEN** в городе есть 100 офферов Kuper, из них 40 привязаны к продуктам с barcode (10 из которых `confirmed`)
- **THEN** элемент `retailers[]` с `retailerCode = "kuper"` содержит `barcodeCoverage = 0.4` и `confirmedBarcodeCoverage = 0.1`

#### Scenario: Zero offers means zero coverage, not NaN
- **WHEN** в городе нет офферов ритейлера
- **THEN** соответствующий `retailers[]` элемент содержит `barcodeCoverage = 0`, `confirmedBarcodeCoverage = 0`, без NaN и без деления на ноль

