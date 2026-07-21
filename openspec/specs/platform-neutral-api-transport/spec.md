# platform-neutral-api-transport

## Purpose
Shared catalogue query serialization and JSON GET transport helpers used by web and mobile without a versioned runtime-validated client.

## Requirements

### Requirement: Shared catalogue query builder
`@smartfood/shared` SHALL expose a platform-neutral helper that serializes the
existing catalogue filter inputs into the query string consumed by
`GET /products`. Web and mobile SHALL use that helper instead of maintaining
separate `URLSearchParams` builders for the same contract.

#### Scenario: Both clients serialize the same catalogue query
- **WHEN** web or mobile requests a filtered product list with city, retailers,
  preset, exclude flags, protein threshold, search text, sort, and page size
- **THEN** both clients build the query through the shared helper and produce
  the same parameter encoding for equivalent inputs

### Requirement: Shared HTTP transport primitive
`@smartfood/shared` SHALL expose a platform-neutral JSON GET transport helper
that accepts a base URL and returns parsed JSON for successful responses, while
surfacing non-OK HTTP responses as failures. The helper SHALL NOT perform
runtime response-schema validation or introduce a versioned API client package.

#### Scenario: Clients fetch JSON through the shared transport
- **WHEN** web or mobile loads cities, filters, retailers, products, or product
  detail over HTTP
- **THEN** the request goes through the shared transport helper configured with
  that app's API base URL

#### Scenario: Runtime-validated client remains deferred
- **WHEN** this change is implemented
- **THEN** no versioned runtime-validated API client is introduced; DTO checking
  remains TypeScript-level until the later trusted-data foundation work
