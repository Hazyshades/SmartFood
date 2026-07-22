## MODIFIED Requirements

### Requirement: Shared producer-consumer path contract
The default TypeScript adapters and Prisma seed SHALL read the Пятёрочка catalog export from `<data-root>/pyaterochka/out` and the Korotko export from `<data-root>/Korotko/out`. The default data root SHALL be the repository root when `SMARTFOOD_DATA_ROOT` is unset. A single-file `pyaterochka/product_result.json` MAY remain as a producer utility artifact but SHALL NOT be the default adapter input for the second retailer.

#### Scenario: Fresh-clone adapter path resolution
- **WHEN** `SMARTFOOD_DATA_ROOT` is unset in a repository clone
- **THEN** adapter construction targets the checked-in Пятёрочка catalog export directory and Korotko export under that clone

#### Scenario: External data root resolution
- **WHEN** `SMARTFOOD_DATA_ROOT` names an external directory with the expected layout
- **THEN** adapter construction and seed target `pyaterochka/out` and `Korotko/out` below that external directory

#### Scenario: Legacy sample path is not default
- **WHEN** default source paths are resolved for ingestion
- **THEN** the resolved Пятёрочка consumer path is the `out` directory rather than `product_result.json`

## ADDED Requirements

### Requirement: Checked-in compact Пятёрочка catalog fixtures
The repository SHALL include a compact offline `pyaterochka/out` fixture set with at least two categories and at least five distinct products so clean-clone demo/tests can exercise a second real retailer without live scraping.

#### Scenario: Compact fixtures present in clone
- **WHEN** a clean clone is inspected without network access
- **THEN** `<repo>/pyaterochka/out` contains manifest metadata and category batches covering ≥5 distinct PLUs across ≥2 categories
