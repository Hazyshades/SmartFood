## ADDED Requirements

### Requirement: Fixture contract feeds the shared ingest writer
Default adapters constructed for the canonical Пятёрочка fixture and Korotko export SHALL remain the input source for catalogue import. Both the thin Prisma seed path and the dedicated ingest command SHALL consume those adapters through the shared idempotent writer.

#### Scenario: Seed and ingest command share fixture inputs
- **WHEN** `SMARTFOOD_DATA_ROOT` is unset and either seed or the ingest command imports the catalogue
- **THEN** both resolve `<repo>/pyaterochka/product_result.json` and `<repo>/Korotko/out` as inputs

#### Scenario: External root remains valid for both entrypoints
- **WHEN** an operator sets `SMARTFOOD_DATA_ROOT` to an external R0-compatible layout
- **THEN** seed and the ingest command both target fixtures under that external root
