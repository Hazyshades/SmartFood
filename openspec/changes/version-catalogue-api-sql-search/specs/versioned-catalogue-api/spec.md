## ADDED Requirements

### Requirement: Public API served under /v1
All catalogue and supporting read endpoints (cities, retailers, filters, products, data-health) SHALL be served under the `/v1` URI prefix.

#### Scenario: Versioned products list
- **WHEN** a client requests the product catalogue list
- **THEN** the successful route is `/v1/products` (not an unversioned `/products`)

#### Scenario: Supporting endpoints are versioned
- **WHEN** a client loads cities, retailers, filters, or data-health
- **THEN** each request targets the corresponding `/v1/...` path

### Requirement: Shared clients use the versioned base
Web, mobile, and API smoke helpers SHALL call versioned paths so clean-clone demos exercise `/v1`.

#### Scenario: Web/mobile catalogue fetch
- **WHEN** the web or mobile app loads catalogue data through the shared client
- **THEN** outgoing HTTP paths include the `/v1` prefix
