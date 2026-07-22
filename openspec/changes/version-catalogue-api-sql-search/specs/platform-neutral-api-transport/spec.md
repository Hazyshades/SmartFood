## MODIFIED Requirements

### Requirement: Shared transport remains available
The shared package SHALL continue to expose a thin JSON GET transport helper for web and mobile. The helper MAY be used internally by higher-level clients.

#### Scenario: Transport fetch
- **WHEN** a caller uses `createApiTransport({ baseUrl }).getJson(path)`
- **THEN** a non-OK HTTP response is surfaced as a failure and OK JSON is returned

## ADDED Requirements

### Requirement: Runtime-validated catalogue client
The shared package SHALL provide a catalogue API client that requests `/v1` routes and validates response bodies with runtime schemas before returning typed data to web/mobile.

#### Scenario: Valid products list payload
- **WHEN** `/v1/products` returns a JSON body matching the products list schema
- **THEN** the client returns the parsed list DTO to the caller

#### Scenario: Invalid payload is rejected
- **WHEN** a `/v1` catalogue response does not match the expected schema
- **THEN** the client fails closed with a validation error instead of returning unchecked data
