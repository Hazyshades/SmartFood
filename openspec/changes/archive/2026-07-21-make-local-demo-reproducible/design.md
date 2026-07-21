## Context

R0 establishes the portable `SMARTFOOD_DATA_ROOT` contract and removes the
machine-specific configuration that currently prevents a portable clone. This
change consumes that contract: the default data root stays unset and resolves
to the repository, while an explicit external root remains supported.

The monorepo currently has a root build order, Prisma migrations and seed data,
but no CI workflow or end-to-end proof that they work together. `db:migrate`
uses the interactive development command, and web/mobile test scripts return
success without running a check. The existing seed is large and generates CUIDs
and observation times, so smoke assertions must discover IDs at runtime rather
than depend on generated values.

## Goals / Non-Goals

**Goals:**

- Make the clean-checkout runtime explicit: Node.js 22.22.0, npm 10.9.4, and
  PostgreSQL 17.
- Provide cross-platform npm commands for a non-interactive migrate-and-seed
  preparation step and a full API/web smoke verification step.
- Exercise the existing catalogue, filter, retailer, detail, and missing
  barcode HTTP contracts against a seeded disposable database.
- Run a real browser check against the built web application and replace
  placeholder client test scripts with actual checks.
- Run the same deterministic sequence in GitHub Actions with a PostgreSQL
  service container and document the required branch-protection follow-up.

**Non-Goals:**

- Refactoring the web or Expo app shells into feature modules (#11).
- Native device/emulator end-to-end testing, barcode scanning UI, or a positive
  barcode lookup fixture.
- New retailers, ingest idempotency/history, schema redesign, or a destructive
  database reset as a normal demo command.
- Configuring repository branch protection through an external GitHub setting.

## Decisions

### Pinned runtime and safe configuration

The repository will declare Node.js 22.22.0 through `.nvmrc`, npm 10.9.4 via
the root package metadata, and the supported Node range in `engines`.
PostgreSQL remains on the existing major-17 Compose/service image. App-local
environment examples will carry only the values each runtime actually reads:
API database/port, Vite API URL, and Expo public API URL. The root data-root
variable is intentionally omitted by default; R0's repository-root fallback is
the portable clean-clone behavior.

An unpinned "current LTS" policy was rejected because it makes CI and a fresh
clone diverge. A root-only web/mobile `.env` was rejected because Vite and Expo
resolve environment files from their application roots.

### Separate development and reproducible migration commands

`db:migrate` will apply checked-in migrations with `prisma migrate deploy` and
is the only migration command used by clean-demo/CI paths. Schema authors keep
an explicitly named `db:migrate:dev` command for `prisma migrate dev`. The
root build continues to run before seed, because workspace packages export
compiled `dist` files that the seed consumes.

This avoids creating a new migration or prompting in CI. It also makes a
failed migration a clear reproducibility failure rather than an accidental
schema change.

### Demo orchestration and cleanup

A TypeScript/Node orchestrator invoked through npm will run build and unit
checks, apply migrations, seed the configured database, start the compiled API
on a dedicated smoke port, wait on `/cities`, execute API assertions, build the
web app with that API URL, and run Playwright against Vite preview. It owns the
child processes and always terminates them on success, failure, or interruption.

Node process control is chosen over shell background syntax so the commands
work on PowerShell, macOS, Linux, and GitHub Actions. Database teardown is not
part of the command: local data is preserved unless an operator explicitly
uses Docker Compose cleanup.

### Stable smoke contract

The smoke script seeds the normal checked-in inputs and discovers the selected
product from `/products?cityId=moscow&pageSize=1`; it never hard-codes a CUID
or observation timestamp. It asserts the known structural contract of cities,
filters, retailers, product list, and product detail. Current adapters provide
no barcode values, so the barcode regression assertion is the existing
deterministic 404 response for a reserved missing code. This validates the
route without falsely adding an R4 scanning feature.

The browser check waits for the seeded product card, opens it, and verifies the
rendered product detail. Test-only stable selectors may be added without
changing visible UX. A `curl`-only check was rejected because it would not
prove that the SPA renders data or opens product detail.

### Client validation boundary

Web and mobile each run a real Vitest suite for their runtime configuration and
continue to run their TypeScript builds. The R1 mobile gate is deliberately a
build plus pure-logic check; emulator/device navigation belongs to the later
client-refactor and R3 validation work. The browser interaction gate provides
the end-user vertical-slice proof for this change.

### CI workflow and merge policy

GitHub Actions will run the same demo verification against an isolated
PostgreSQL service on pull requests and pushes. The workflow exposes one
stable job name for a repository administrator to mark as required. A workflow
file alone cannot block merges, so the documentation will explicitly identify
the branch-protection/ruleset configuration as a manual rollout step.

## Risks / Trade-offs

- [Seed input is large and changes over time] → Assert API structure and the
  discovered product rather than item count, CUID, or timestamp.
- [Playwright browser binaries are not present locally] → Provide a documented
  install command and install Chromium in CI before smoke execution.
- [A local API already occupies the smoke port] → Fail with a clear process
  error and allow a documented port override rather than silently reusing an
  unknown server.
- [R0 and this branch both initialize OpenSpec] → Use the standard repo-local
  layout and a distinct change directory so the R0 merge remains additive.
- [Branch protection needs GitHub administration rights] → Keep it out of code
  changes and record the required status-check rollout explicitly.

## Migration Plan

1. Merge the R0 portable data-root work and retain its repository-default
   behavior.
2. Add runtime/config metadata, non-interactive migration scripts, smoke
   scripts, and app-local examples.
3. Run the documented clean-demo sequence against the local Compose database.
4. Add the CI workflow and verify it on a pull request.
5. An administrator marks the completed CI job as required before merge.

Rollback consists of reverting this change. Existing development migrations
remain available under their explicit development-only command, and no normal
demo command deletes local database volumes.

## Open Questions

- None blocking implementation. The first R1 client-module refactor remains a
  separate #11 change after this gate is green.
