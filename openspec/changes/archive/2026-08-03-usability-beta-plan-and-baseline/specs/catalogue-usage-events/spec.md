## MODIFIED Requirements

### Requirement: Funnel report
A locally runnable report command SHALL compute, over the `events` table for a given period, the funnel `search_performed → product_opened → store_link_clicked` and the `stale_data_shown` / `api_error` counters. Funnel counts SHALL be reported both in total and broken down by `client` (`web` | `mobile`). The report SHALL also compute median seconds from a user's first `search_performed` to the same user's first `product_opened`, grouped by client, and SHALL support a CSV output mode aligned with the per-client funnel.

#### Scenario: Report on a local database
- **WHEN** the report command runs against a local database containing events of every dictionary name
- **THEN** it prints per-step funnel counts, per-client funnel counts, the stale/error counters for the period, and the median time-to-detail per client

#### Scenario: CSV output
- **WHEN** the report is invoked with `--format=csv`
- **THEN** the output is a flat CSV with header `client,step,events,uniqueInstalls,medianSecondsToDetail` and one row per (client, step)
