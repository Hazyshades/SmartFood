## ADDED Requirements

### Requirement: Data-health endpoint
The API SHALL expose a read-only data-health report for a city that includes offer freshness mix, ingredients/nutrition coverage, per-retailer breakdown, and recent ingestion runs with quality gate status.

#### Scenario: Operator requests city health
- **WHEN** a client calls the data-health endpoint with a city id
- **THEN** the response includes overall metrics, per-retailer rows, and recent runs without mutating data

#### Scenario: Freshness uses shared SLO
- **WHEN** the data-health report classifies offer freshness
- **THEN** it uses the same freshness helper/SLO window as catalogue offer DTOs
