## MODIFIED Requirements

### Requirement: Shared idempotent catalog writer
The system SHALL provide a single catalog ingestion writer used by both the development seed path and a dedicated ingest command. The writer SHALL upsert products, source links, nutrition, ingredient text, ingredient flags, and the current offer without issuing a table-wide `deleteMany` on `RawProductSnapshot`, `ProductOffer`, or `OfferObservation`. For each upserted current offer, the writer SHALL also append an `OfferObservation`.

#### Scenario: Repeated import with identical fixture input
- **WHEN** the same normalized fixture catalog is imported twice into the same database
- **THEN** product and current-offer counts for those external keys do not increase on the second run

#### Scenario: Seed uses the shared writer
- **WHEN** `db:seed` / demo preparation imports catalogue observations
- **THEN** it invokes the shared writer rather than a separate destructive import path

#### Scenario: Offer history grows while current offer stays singular
- **WHEN** the same offer key is imported twice through the shared writer
- **THEN** current-offer cardinality for the key stays one and offer-observation cardinality increases
