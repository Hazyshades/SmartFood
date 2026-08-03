# catalogue-usage-events Specification

## Purpose
TBD - created by archiving change add-catalogue-events-contract. Update Purpose after archive.
## Requirements
### Requirement: Shared event dictionary
The event name dictionary and the Zod schemas for a single event and the batch envelope SHALL be exported from `@smartfood/shared` and SHALL be the only source of event names for web, mobile, and API. The v1 dictionary SHALL contain exactly: `session_started`, `search_performed`, `product_opened`, `comparison_viewed`, `stale_data_shown`, `store_link_clicked`, `api_error`.

#### Scenario: Event name outside the dictionary
- **WHEN** a batch contains an event whose `name` is not in the dictionary enum
- **THEN** schema validation rejects that event identically on the client and on the API

### Requirement: Batch endpoint accepts and acknowledges events
`POST /v1/events` SHALL accept an envelope with 1–50 events and respond `202` with `accepted`, `duplicates`, and `rejected` counters. Envelopes with more than 50 events SHALL be rejected with `400` without persisting anything. Invalid items inside a valid envelope SHALL be rejected individually without failing the batch.

#### Scenario: Valid batch
- **WHEN** a client posts an envelope with `installId` and three valid events with unique `eventId` values
- **THEN** the API responds `202` with `accepted = 3` and the events are stored in the `events` table

#### Scenario: Oversized batch
- **WHEN** a client posts an envelope with 51 events
- **THEN** the API responds `400` and no events are persisted

#### Scenario: Partially invalid batch
- **WHEN** a client posts 2 valid events and 1 event with an unknown `name`
- **THEN** the API responds `202` with `accepted = 2`, `rejected = 1`, and the valid events are stored

### Requirement: Idempotency by eventId
Re-delivery of an event whose client-generated `eventId` is already stored SHALL NOT create a duplicate row; the `events` table SHALL enforce a unique constraint on `eventId`.

#### Scenario: Repeated flush after a network timeout
- **WHEN** a batch containing already-stored `eventId = X` is delivered again
- **THEN** the API responds `202` with `duplicates >= 1` and exactly one row with `eventId = X` exists

### Requirement: No PII in events
The envelope schema SHALL NOT contain fields for email, phone, name, or IP address; allowed identity fields are anonymous `installId`, optional `sessionId`, `client` (`web` | `mobile`), and `appVersion`. The API SHALL NOT persist the sender IP address.

#### Scenario: Envelope with extraneous top-level fields
- **WHEN** an envelope carries an extra top-level field (e.g. `email`)
- **THEN** the schema rejects or strips the field (behavior fixed in the schema) and the field never reaches the database

### Requirement: Funnel report
A locally runnable report command SHALL compute, over the `events` table for a given period, the funnel `search_performed → product_opened → store_link_clicked` and the `stale_data_shown` / `api_error` counters. Funnel counts SHALL be reported both in total and broken down by `client` (`web` | `mobile`). The report SHALL also compute median seconds from a user's first `search_performed` to the same user's first `product_opened`, grouped by client, and SHALL support a CSV output mode aligned with the per-client funnel.

#### Scenario: Report on a local database
- **WHEN** the report command runs against a local database containing events of every dictionary name
- **THEN** it prints per-step funnel counts, per-client funnel counts, the stale/error counters for the period, and the median time-to-detail per client

#### Scenario: CSV output
- **WHEN** the report is invoked with `--format=csv`
- **THEN** the output is a flat CSV with header `client,step,events,uniqueInstalls,medianSecondsToDetail` and one row per (client, step)

