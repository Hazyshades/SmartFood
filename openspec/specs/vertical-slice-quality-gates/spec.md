# vertical-slice-quality-gates

## Purpose
Local and CI quality gates that exercise real build, migrate, seed, API, web, and mobile validation for the catalogue vertical slice.

## Requirements

### Requirement: Executable local quality gates
The repository SHALL expose npm commands for unit validation, API smoke, web
browser smoke, mobile validation, and the full demo verification. Those
commands SHALL execute a real check and return a non-zero exit status when the
check fails; web and mobile SHALL NOT use success-only placeholder commands.

#### Scenario: Client validation is not a placeholder
- **WHEN** the root validation command invokes web and mobile workspace checks
- **THEN** each workspace runs its declared TypeScript or test validation and
  no `echo`-only script can report success in its place

#### Scenario: Full demo verification fails on a broken step
- **WHEN** build, migration, seed, API smoke, or web smoke returns a failure
- **THEN** the full demo verification command exits unsuccessfully and stops
  the started child processes

### Requirement: Seeded API vertical-slice smoke
After demo preparation, the API smoke command SHALL verify the existing HTTP
contracts for cities, filters, retailers, catalogue list, product detail, and
barcode lookup against the seeded database. It SHALL discover product IDs from
the catalogue response rather than rely on generated database IDs or observed
timestamps.

#### Scenario: Catalogue detail is available after seed
- **WHEN** the smoke API is started against a successfully seeded database
- **THEN** `/cities` includes `moscow`, `/filters` includes flags and presets,
  `/retailers?cityId=moscow` reports a retailer with data, `/products` returns
  an item, and `/products/:id` returns detail for that discovered item

#### Scenario: Existing barcode route retains its missing-data contract
- **WHEN** the smoke command requests `/products/by-barcode/0000000000000`
  after the normal seed
- **THEN** the API responds with HTTP 404 and identifies that barcode as not
  found locally

### Requirement: Browser-rendered web smoke
The quality gate SHALL build the web application against the smoke API and use
a Chromium browser to prove that a seeded catalogue product renders and its
product detail can be opened. The gate SHALL clean up the API and web preview
processes after completion.

#### Scenario: Browser opens a seeded product detail
- **WHEN** the web smoke command runs against the prepared demo database
- **THEN** Chromium loads the built application, finds a seeded product card,
  opens it, and observes the corresponding product detail without a client
  console error

### Requirement: Continuous vertical-slice validation
GitHub Actions SHALL run the full reproducible demo verification on pull
requests and pushes with an isolated PostgreSQL 17 service. The repository
documentation SHALL identify the workflow's stable job name that an
administrator must configure as a required status check.

#### Scenario: Pull request receives a real vertical-slice result
- **WHEN** a pull request changes the repository
- **THEN** CI installs dependencies with `npm ci`, prepares the isolated
  database, and publishes a passing or failing result from the complete demo
  verification job

#### Scenario: Merge protection is configured by an administrator
- **WHEN** the CI workflow has been introduced
- **THEN** the developer documentation names its status check and states that
  a repository administrator must mark it required to block merges
