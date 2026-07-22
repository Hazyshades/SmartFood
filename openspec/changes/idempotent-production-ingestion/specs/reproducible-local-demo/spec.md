## MODIFIED Requirements

### Requirement: Non-interactive demo database preparation
The repository SHALL provide a non-interactive command that applies only
checked-in Prisma migrations, seeds reference data, imports the catalogue
through the shared idempotent ingest writer, and does not create a migration
or delete Docker volumes. The command SHALL build workspace dependencies
before seed/ingest consume their compiled exports. Catalogue import during
demo preparation SHALL NOT perform table-wide deletes of snapshots or offers.

#### Scenario: Empty disposable database is prepared
- **WHEN** PostgreSQL 17 is reachable through `DATABASE_URL` and the demo
  preparation command is run against an empty database
- **THEN** checked-in migrations are applied, reference data is seeded, the
  catalogue import completes through the shared writer, and no interactive
  prompt or new migration is created

#### Scenario: Prepared database is used again
- **WHEN** the demo preparation command is run against a database with the
  checked-in migrations already applied and catalogue data present
- **THEN** it applies no new schema migration, completes without deleting the
  database volume, and does not wipe existing snapshots/offers via table-wide
  `deleteMany`

## ADDED Requirements

### Requirement: Demo seed remains a thin wrapper
The Prisma seed entry used by demo/CI SHALL upsert only reference entities
(cities, retailers, reference stores, filter presets) and then invoke the
shared catalogue ingest writer for fixture observations.

#### Scenario: Seed no longer owns destructive catalogue replacement
- **WHEN** a reviewer inspects the seed entrypoint used by `db:seed`
- **THEN** catalogue persistence goes through the shared writer and the seed
  does not contain table-wide snapshot/offer wipe logic
