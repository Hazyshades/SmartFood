# usability-beta-programme Specification

## Purpose
TBD - created by archiving change usability-beta-plan-and-baseline. Update Purpose after archive.
## Requirements
### Requirement: Documented usability beta protocol
`docs/usability-beta.md` SHALL define the goals of the R3 usability beta, participant selection criteria (5–8 people, minimal PII), the exact task list for web and mobile beta, an observation protocol, a feedback channel, and a baseline-filling checklist to be executed after the first week.

#### Scenario: Beta operator has enough to run a session
- **WHEN** an operator opens `docs/usability-beta.md`
- **THEN** they can follow it end-to-end to run a session and know exactly which fields to fill in `docs/product-analytics.md` after week 1

### Requirement: Product analytics baseline definitions
`docs/product-analytics.md` SHALL enumerate every R3 dictionary event, name each baseline metric (activation, search→detail, comparison_viewed per session, stale_rate, api_error_rate) with its formula, and mark values as `TBD (fill after week 1)` until real data are available.

#### Scenario: Analyst reads the metric list before baseline exists
- **WHEN** an analyst opens `docs/product-analytics.md` before real beta data is ingested
- **THEN** every baseline value is explicitly `TBD (fill after week 1)` and every metric definition includes the SQL/aggregate it is derived from

