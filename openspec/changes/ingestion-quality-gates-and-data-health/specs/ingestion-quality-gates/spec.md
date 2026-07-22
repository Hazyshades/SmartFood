## ADDED Requirements

### Requirement: Per-run quality report and gate
Each catalogue ingestion run SHALL compute a quality report covering at least imported product count, ingredients coverage, nutrition coverage, and a gate status of , , or . The report SHALL be persisted on the .

#### Scenario: Empty successful write is a failed gate
- **WHEN** an ingest run completes without upserting any products
- **THEN** the run quality gate status is  and the report includes zero product count

#### Scenario: Low coverage warns
- **WHEN** an ingest run imports products but ingredients coverage is below the configured warn threshold
- **THEN** the run quality gate status is  and coverage metrics are present in the report

#### Scenario: Healthy import passes
- **WHEN** an ingest run imports products with ingredients and nutrition coverage at or above warn thresholds
- **THEN** the run quality gate status is 
