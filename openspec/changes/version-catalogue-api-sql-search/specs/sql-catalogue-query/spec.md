## ADDED Requirements

### Requirement: SQL-backed pagination
`GET /v1/products` SHALL compute `total` and the current page in the database layer using count + skip/take (or equivalent SQL LIMIT/OFFSET). It SHALL NOT load the entire filtered result set into application memory solely to paginate.

#### Scenario: Second page does not require full materialization
- **WHEN** a client requests `page=2&pageSize=20` for a city with more than 40 matching products
- **THEN** the API returns at most 20 items and a `total` reflecting all matches without sorting the full set in Node

### Requirement: SQL-backed sorting
Supported `sort` values (`relevance`, `name_asc`, `price_asc`, `protein_desc`) SHALL be applied by PostgreSQL/Prisma ordering before pagination.

#### Scenario: Name sort
- **WHEN** `sort=name_asc`
- **THEN** returned page items are ordered by product name ascending as produced by the database query

#### Scenario: Protein sort
- **WHEN** `sort=protein_desc`
- **THEN** ordering uses nutrition protein values from the database relation/query

### Requirement: Search remains database-backed
Text search (`q`) SHALL continue to use PostgreSQL full-text and/or ILIKE against `searchText`, composed with filters before pagination.

#### Scenario: Empty search page
- **WHEN** `q` matches no products
- **THEN** the API returns zero items and `total=0` without error
