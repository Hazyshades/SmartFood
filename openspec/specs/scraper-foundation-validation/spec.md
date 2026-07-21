## Purpose

Репозиторий предоставляет быстрые офлайн-проверки импортов и path/fixture contract перед запуском скрейпера или seed.

## Requirements

### Requirement: Offline path and fixture regression checks
The repository SHALL provide automated checks for data-root precedence, CWD-independent path resolution, browser-profile defaults, supported-entrypoint imports, and the canonical fixture-to-adapter contract. These checks SHALL run without retailer network access, browser launch, database access, or mutation of tracked fixtures.

#### Scenario: Offline validation passes in a clean local checkout
- **WHEN** a developer runs the documented scraper and ingest foundation checks without retailer credentials or a running database
- **THEN** the checks validate the local contracts and complete without network or browser activity

#### Scenario: Contract regression is detected
- **WHEN** a producer default or consumer path diverges from the canonical fixture contract
- **THEN** the automated checks fail with an assertion identifying the mismatched path or entrypoint

### Requirement: Single documented data-root configuration
The environment example and developer documentation SHALL present `SMARTFOOD_DATA_ROOT` as an optional portable override and SHALL NOT prescribe an absolute path belonging to a particular developer machine.

#### Scenario: New developer follows the documented default
- **WHEN** a developer clones the repository and leaves `SMARTFOOD_DATA_ROOT` unset
- **THEN** the documented scraper and ingest commands use the repository-root data layout

#### Scenario: Developer uses external data
- **WHEN** a developer needs data outside the clone
- **THEN** the documentation shows how to set `SMARTFOOD_DATA_ROOT` to a directory with the expected layout
