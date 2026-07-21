## Why

SmartFood cannot yet prove that a clean clone can build, migrate, seed, and
serve the existing catalogue without a developer knowing local setup details.
The current test commands allow web and mobile validation to pass without
running tests, so regressions in the vertical slice can reach a merge unnoticed.

R0's portable data-root contract is an input to this change. R1 must turn that
stable foundation into a repeatable developer and CI workflow before client
feature refactoring begins.

## What Changes

- Define the supported local runtime and a documented clean-clone demo command
  sequence for Node.js, npm, PostgreSQL, and the existing data-root contract.
- Add explicit non-interactive commands for build, database migration, seed,
  API smoke, web smoke, and mobile validation; remove success-only test
  placeholders from the quality path.
- Add CI quality gates that exercise a disposable PostgreSQL database and the
  real catalogue-to-product-detail vertical slice before merge.
- Add deterministic smoke fixtures and assertions for catalogue, filters,
  product detail, and the existing barcode lookup contract, without adding a
  barcode scanning product flow.
- Document failure-safe local setup and cleanup so a new developer can run the
  same verified workflow without machine-specific paths or hidden state.

## Capabilities

### New Capabilities

- `reproducible-local-demo`: A clean checkout can prepare a disposable local
  database and run the existing SmartFood catalogue demo through documented,
  deterministic commands.
- `vertical-slice-quality-gates`: Local and CI validation exercise real build,
  migration, seed, API, web, and mobile checks instead of placeholder success
  commands.

### Modified Capabilities

- None.

## Impact

- Root and workspace npm scripts; Prisma migration and seed invocation.
- New CI workflow, smoke-test tooling, and disposable PostgreSQL configuration.
- API seed/test fixtures and regression checks for existing HTTP endpoints.
- Local-start documentation and environment examples, building on the R0
  `SMARTFOOD_DATA_ROOT` contract.
- No new retailer, scanner, account, UI redesign, history, or ingest
  idempotency behavior.
