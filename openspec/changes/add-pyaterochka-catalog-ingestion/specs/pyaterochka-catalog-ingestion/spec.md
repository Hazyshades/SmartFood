## ADDED Requirements

### Requirement: Catalog adapter reads multi-product export
The default Пятёрочка retailer adapter SHALL load products from a multi-file catalog export directory rather than a single sample product file. Duplicate PLUs across category batches SHALL collapse to one catalog item keyed by string PLU.

#### Scenario: Directory export yields multiple products
- **WHEN** `<data-root>/pyaterochka/out` contains category batch files with at least five distinct PLUs across two categories
- **THEN** `fetchCatalog` returns at least five `SourceCatalogItem` rows with distinct `sourceProductId` values

#### Scenario: Duplicate PLU across categories merges
- **WHEN** the same PLU appears in two category batch files
- **THEN** the adapter returns exactly one catalog item for that PLU

### Requirement: Normalized offers carry store context and availability
Catalog normalization SHALL set `retailerCode` to `pyaterochka`, use string PLU as `sourceProductId`, propagate `referenceStoreCode` from export `sap_code`/manifest when present, preserve observation timestamp evidence from the export, and map availability from the source payload.

#### Scenario: SAP code becomes reference store
- **WHEN** a product envelope or manifest includes `sap_code` `35XY`
- **THEN** the normalized offer uses `35XY` as `referenceStoreCode`

#### Scenario: Availability mapping
- **WHEN** a product payload marks `is_available` as false
- **THEN** the normalized offer availability is `unavailable`

### Requirement: Default ingest wires catalog adapter
`createDefaultAdapters(dataRoot)` SHALL include the Пятёрочка catalog adapter pointed at the canonical `pyaterochka/out` path and SHALL NOT depend on `pyaterochka/product_result.json` for the default second retailer.

#### Scenario: Fresh-clone default adapters
- **WHEN** default adapters are constructed with the repository data root
- **THEN** the Пятёрочка adapter target is `<data-root>/pyaterochka/out` and loading normalized products can include more than one Пятёрочка offer when fixtures are present

### Requirement: Offline regression coverage for catalog adapter
The repository SHALL provide offline tests that exercise catalog listing, PLU identity, store/availability mapping, and path wiring without live network access to 5ka.ru.

#### Scenario: Adapter unit tests run offline
- **WHEN** ingest package unit tests execute on a clean clone
- **THEN** Пятёрочка catalog adapter tests pass using checked-in fixtures only
