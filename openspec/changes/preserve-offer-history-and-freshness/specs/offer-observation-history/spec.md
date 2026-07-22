## ADDED Requirements

### Requirement: Append-only offer observations
The system SHALL persist an `OfferObservation` row for each catalogue import that upserts a current `ProductOffer`. Observations SHALL capture price, availability, observedAt, retailer/city identity, and the originating `IngestionRun` when available.

#### Scenario: First import creates current offer and observation
- **WHEN** a product offer is imported for a new `(productId, cityId, retailerCode)`
- **THEN** one current `ProductOffer` exists and one `OfferObservation` is stored for that observation

#### Scenario: Re-import preserves prior observations
- **WHEN** the same offer key is imported again with a newer price
- **THEN** exactly one current `ProductOffer` remains with the latest price/observedAt AND previous `OfferObservation` rows remain queryable alongside the new observation

### Requirement: Non-destructive observation retention
Catalogue import SHALL NOT delete existing `OfferObservation` rows as part of a normal update path.

#### Scenario: Second ingest keeps history count growing
- **WHEN** two successful imports write the same offer key
- **THEN** observation count for that key is at least two and no table-wide observation delete is issued
