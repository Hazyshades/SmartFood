# catalogue-barcode-enrichment Specification

## Purpose
TBD - created by archiving change enrich-catalogue-barcodes. Update Purpose after archive.
## Requirements
### Requirement: Barcode enrichment uses explicit confidence, not implicit trust

Каждый `Product` в БД SHALL иметь пару `barcodeSource` (`"retailer" | "openfoodfacts" | null`) и `barcodeConfidence` (`"confirmed" | "likely" | "unknown" | "conflict"`); отсутствие EAN — это `barcodeSource = null, barcodeConfidence = "unknown"`.

#### Scenario: Retailer-provided EAN is confirmed
- **WHEN** ingest получает продукт со штрихкодом из ритейлера
- **THEN** записывается `barcodeSource = "retailer"`, `barcodeConfidence = "confirmed"`, а `canonicalKey` использует `barcode:<EAN>`

#### Scenario: OFF fuzzy match is likely
- **WHEN** enrichment находит совпадение в Open Food Facts с суммарным score ≥ 0.6 и дельтой к второму кандидату ≥ 0.1
- **THEN** продукту присваивается `barcode = <EAN>`, `barcodeSource = "openfoodfacts"`, `barcodeConfidence = "likely"`, а `canonicalKey` **не пересчитывается**

#### Scenario: Ambiguous match yields no enrichment
- **WHEN** OFF возвращает два кандидата со score в пределах 0.1
- **THEN** enrichment оставляет `barcode = null` и не поднимает confidence

### Requirement: Conflicting barcodes never merge distinct products

Если после enrichment два разных `Product.id` претендуют на один EAN, оба SHALL получить `barcode = null`, `barcodeSource = null`, `barcodeConfidence = "conflict"`; enrichment-отчёт SHALL перечислить конфликты и не менять `canonicalKey`.

#### Scenario: Two catalog rows claim the same EAN
- **WHEN** enrichment attempts to set `barcode = "4600000000001"` on two products
- **THEN** обоим ставится `barcodeConfidence = "conflict"`, `barcode = null`, и отчёт содержит запись с обоими `Product.id`

### Requirement: Barcode matcher is a pure, offline-testable function

Функция `matchBarcodeCandidates` SHALL быть детерминированной, не зависеть от сети и возвращать `{ barcode, score } | null` на основе токенизированной оценки имени, бренда и графажа против входного массива кандидатов.

#### Scenario: Deterministic match on shared fixture
- **WHEN** тесту передан один и тот же fixture-набор кандидатов
- **THEN** функция возвращает тот же `barcode` и тот же `score` при каждом вызове, без обращений к сети

### Requirement: Enrichment CLI supports dry-run and pluggable source

`apps/api/prisma/enrich-barcodes.ts` SHALL поддерживать `--dry-run` (никаких записей в БД), `--source live|fixture` (default `fixture`), `--limit N`, `--retailer <code>`, `--min-score` и печатать таблицу «обновлено / пропущено / конфликтов».

#### Scenario: Dry-run does not touch the database
- **WHEN** CLI запущен с `--dry-run`
- **THEN** ни `Product.update`, ни `Product.upsert` не вызывается, а stdout содержит счётчики предполагаемых изменений и конфликтов

