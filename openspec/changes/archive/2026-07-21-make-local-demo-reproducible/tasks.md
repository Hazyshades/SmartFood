## 1. Runtime and local-demo contract

- [x] 1.1 Pin the supported Node/npm runtime, add non-interactive Prisma migration scripts, and expose root build, unit, preparation, and verification commands.
- [x] 1.2 Add safe API, web, and Expo environment examples that rely on the R0 repository-default data root unless an external root is explicitly set.
- [x] 1.3 Replace web and mobile success-only test placeholders with real client validation and focused tests.

## 2. Vertical-slice smoke implementation

- [x] 2.1 Implement a cross-platform API smoke runner that starts the built API, waits for readiness, and verifies seeded cities, filters, retailers, catalogue, detail, and missing-barcode behavior.
- [x] 2.2 Add deterministic web test selectors and a Chromium Playwright smoke that proves the built SPA renders a seeded product and opens its detail.
- [x] 2.3 Implement the cross-platform demo orchestrator with environment forwarding, build-before-seed ordering, ephemeral server lifecycle, and reliable child-process cleanup.

## 3. Continuous verification and guidance

- [x] 3.1 Add a GitHub Actions vertical-slice job with pinned Node setup, npm cache/install, PostgreSQL 17 service, Chromium installation, and the full demo verification command.
- [x] 3.2 Document the clean-clone setup, local verification commands, explicit cleanup, browser installation, per-app configuration, and required-status-check rollout.

## 4. Regression verification

- [x] 4.1 Update the lockfile and run the focused script type-check, unit, build, Playwright discovery, diff, and OpenSpec validation checks.
- [x] 4.2 Run the full PostgreSQL-backed migration/seed, API smoke, and browser smoke path locally or in CI.
