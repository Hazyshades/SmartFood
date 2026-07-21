## Purpose

Producer fixture, TypeScript ingest, Prisma seed и их тесты используют единый проверяемый путь и формат входных данных.

## Requirements

### Requirement: Canonical Пятёрочка fixture output
The Пятёрочка product scraper SHALL default its output to `<data-root>/pyaterochka/product_result.json`. It SHALL create the containing directory before writing. An explicit absolute or relative output option SHALL remain available for alternate artifacts.

#### Scenario: Default export targets the ingestion fixture
- **WHEN** the scraper is invoked without `--output` and resolves a data root
- **THEN** it selects `<data-root>/pyaterochka/product_result.json` as its output path

#### Scenario: Alternate export remains isolated
- **WHEN** an operator supplies an explicit output path
- **THEN** the scraper writes to that path rather than replacing the canonical fixture

### Requirement: Shared producer-consumer path contract
The default TypeScript adapters and Prisma seed SHALL read the Пятёрочка fixture from `<data-root>/pyaterochka/product_result.json` and the Korotko export from `<data-root>/Korotko/out`. The default data root SHALL be the repository root when `SMARTFOOD_DATA_ROOT` is unset.

#### Scenario: Fresh-clone adapter path resolution
- **WHEN** `SMARTFOOD_DATA_ROOT` is unset in a repository clone
- **THEN** adapter construction targets the checked-in Пятёрочка fixture and Korotko export under that clone

#### Scenario: External data root resolution
- **WHEN** `SMARTFOOD_DATA_ROOT` names an external directory with the expected layout
- **THEN** adapter construction and seed target the fixture and export below that external directory
