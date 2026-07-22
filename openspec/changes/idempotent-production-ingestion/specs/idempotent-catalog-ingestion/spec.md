## ADDED Requirements

### Requirement: Shared idempotent catalog writer
The system SHALL provide a single catalog ingestion writer used by both the development seed path and a dedicated ingest command. The writer SHALL upsert products, source links, nutrition, ingredient text, ingredient flags, and the current offer without issuing a table-wide `deleteMany` on `RawProductSnapshot` or `ProductOffer`.

#### Scenario: Repeated import with identical fixture input
- **WHEN** the same normalized fixture catalog is imported twice into the same database
- **THEN** product and current-offer counts for those external keys do not increase on the second run

#### Scenario: Seed uses the shared writer
- **WHEN** `db:seed` / demo preparation imports catalogue observations
- **THEN** it invokes the shared writer rather than a separate destructive import path

### Requirement: Ingestion run provenance
Every catalogue import SHALL create an `IngestionRun` record that captures at least started/finished timestamps, data root or source descriptor, status, and summary counts. Created or updated snapshots and offers from that import SHALL be associable with the run.

#### Scenario: Successful fixture import records a run
- **WHEN** an ingest command completes successfully against checked-in fixtures
- **THEN** an `IngestionRun` exists with success status and non-zero imported observation counts

#### Scenario: Failed import is diagnosable
- **WHEN** an ingest run fails after starting
- **THEN** the corresponding `IngestionRun` is marked failed and retains enough context to identify the source and timing

### Requirement: Stable current offer identity
The current `ProductOffer` SHALL be uniquely identified by `(productId, cityId, retailerCode)`. Re-importing an observation for that key SHALL update the current offer fields (price, availability, observedAt, reference store attributes, sourceUrl) instead of inserting a duplicate current offer.

#### Scenario: Second observation updates the same offer
- **WHEN** a product observation is imported again for the same product, city, and retailer with a newer price
- **THEN** exactly one current offer remains for that key and its price/observedAt reflect the latest import

#### Scenario: Reference store is an attribute
- **WHEN** a re-import changes only `referenceStoreCode` / `referenceStoreName` for an existing offer key
- **THEN** the same offer row is updated and no second current offer is created

### Requirement: Non-destructive snapshot retention
Catalogue import SHALL NOT wipe all raw snapshots before writing. Each import SHALL persist the raw snapshot payload for imported observations and link it to the active `IngestionRun`.

#### Scenario: Re-import preserves prior snapshots
- **WHEN** a catalog import runs after a previous successful import
- **THEN** previously stored `RawProductSnapshot` rows remain queryable and new snapshots for the new run are added

### Requirement: Dedicated ingest entrypoint
The repository SHALL expose a documented non-interactive ingest command that resolves `SMARTFOOD_DATA_ROOT` or the repository root, loads default adapters, writes through the shared idempotent writer, and exits non-zero on failure.

#### Scenario: Operator imports fixtures without prisma seed
- **WHEN** reference data already exists and the ingest command is run with unset `SMARTFOOD_DATA_ROOT`
- **THEN** checked-in fixtures are imported idempotently and the process exits successfully

#### Scenario: External data root import
- **WHEN** `SMARTFOOD_DATA_ROOT` points to an R0-compatible external layout
- **THEN** the ingest command imports from that root without rewriting repository configuration files
