## ADDED Requirements

### Requirement: Derived offer freshness state
Catalogue API offer DTOs SHALL include a `freshness` field with one of `fresh`, `stale`, or `unknown`, derived from `observedAt` and a configured max-age window.

#### Scenario: Recent observation is fresh
- **WHEN** an offer `observedAt` is within the configured max-age window
- **THEN** the API DTO reports `freshness: "fresh"`

#### Scenario: Old observation is stale
- **WHEN** an offer `observedAt` is older than the configured max-age window
- **THEN** the API DTO reports `freshness: "stale"` and still includes the original `observedAt` timestamp

### Requirement: Configurable freshness window
The freshness max-age window SHALL be configurable for the API process and documented with a default suitable for local demo/CI.

#### Scenario: Default window is documented
- **WHEN** an operator inspects API env example/docs
- **THEN** the default freshness max-age hours value is discoverable without reading source
