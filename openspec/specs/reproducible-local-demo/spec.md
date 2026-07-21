# reproducible-local-demo

## Purpose
Clean-clone local demo preparation using the portable data-root contract and documented non-interactive commands.

## Requirements

### Requirement: Supported clean-checkout runtime
The repository SHALL declare Node.js 22.22.0, npm 10.9.4, and PostgreSQL 17 as
the supported runtime for the reproducible demo. The documented workflow SHALL
use `npm ci` and SHALL not require a machine-specific `SMARTFOOD_DATA_ROOT`
value when the checked-in data is used.

#### Scenario: Developer starts from a clean checkout
- **WHEN** a developer uses the declared Node/npm runtime in a fresh clone and
  leaves `SMARTFOOD_DATA_ROOT` unset
- **THEN** the documented installation and demo preparation commands resolve
  the repository's checked-in data and complete without an absolute local path

#### Scenario: Developer uses an external data root
- **WHEN** a developer sets `SMARTFOOD_DATA_ROOT` to an R0-compatible external
  data root before running the demo preparation command
- **THEN** migration and seed use that explicit root without changing the
  repository configuration files

### Requirement: Non-interactive demo database preparation
The repository SHALL provide a non-interactive command that applies only
checked-in Prisma migrations, seeds the configured database, and does not
create a migration or delete Docker volumes. The command SHALL build workspace
dependencies before seed consumes their compiled exports.

#### Scenario: Empty disposable database is prepared
- **WHEN** PostgreSQL 17 is reachable through `DATABASE_URL` and the demo
  preparation command is run against an empty database
- **THEN** checked-in migrations are applied, the existing catalogue seed
  completes, and no interactive prompt or new migration is created

#### Scenario: Prepared database is used again
- **WHEN** the demo preparation command is run against a database with the
  checked-in migrations already applied
- **THEN** it applies no new schema migration and completes using the existing
  seed behavior without deleting the database volume

### Requirement: Application-local safe configuration examples
The repository SHALL provide safe API, web, and mobile environment examples
using only configuration values consumed by their respective runtimes. The
examples SHALL not prescribe a developer-specific absolute data-root path.

#### Scenario: Web developer configures the API origin
- **WHEN** a developer copies the web environment example and sets a valid
  `VITE_API_URL`
- **THEN** the built web application targets that API origin without requiring
  a root-level Vite environment file

#### Scenario: Mobile developer configures the API origin
- **WHEN** a developer copies the mobile environment example and sets a valid
  `EXPO_PUBLIC_API_URL`
- **THEN** Expo receives the configured public API origin without an implicit
  browser-specific default
