## Context

`make-local-demo-reproducible` (#10) gives SmartFood a deterministic demo and
CI path. The remaining R1 enabling work (#11) is structural: both clients still
live in large shell files that own fetch wrappers, query serialization, filter
state, catalogue rendering, and product detail presentation together.

Roadmap R1 asks for feature modules (`catalog`, `filters`, `product-detail`,
`api`, `shared-ui`) and shared contracts/tokens, while the versioned
runtime-validated API client stays in R2. The earlier R1 decision set narrows
this further: extract platform-neutral transport/query primitives now, keep
mobile CI smoke as typecheck/build plus deterministic navigation/state checks
without an emulator, and do not invent a positive barcode fixture or scanner
flow.

## Goals / Non-Goals

**Goals:**

- Make web and mobile catalogue features independently editable without rewriting
  the whole shell.
- Share catalogue query building and a thin HTTP transport helper between
  clients.
- Preserve current visual UX and existing HTTP contracts.
- Add deterministic mobile navigation/state unit smoke so `validate:mobile`
  proves more than URL resolution alone.

**Non-Goals:**

- Versioned runtime-validated API client, response schema parsing, or generated
  OpenAPI client (R2).
- Visual redesign, design-token systems, cross-platform UI-kit, accessibility
  overhaul (later releases).
- Emulator/device e2e, barcode scanning UI, positive barcode seed fixture,
  accounts, ingest idempotency/history, or new retailers.
- Changing NestJS routes or Prisma schema.

## Decisions

### Feature-module layout inside each client

Web and mobile each get the same logical feature folders:

- `api/` — thin wrappers that call shared transport helpers with the app base URL
- `catalog/` — list/grid, empty/loading/error composition for product browsing
- `filters/` — filter panel/state helpers and active-filter presentation
- `product-detail/` — detail drawer/screen presentation
- `shared-ui/` — chips, macros, confidence/badge helpers reused inside that app
- shell entry (`main.tsx` / `App.tsx`) — composition only

Platform-specific React/React Native components stay in their app. Shared code
is limited to pure TypeScript that does not import DOM or React Native.

Alternatives rejected: one shared React Native Web UI package (too early and
roadmap forbids premature UI-kit), and a single mega `components/` dump (does
not create independent change boundaries).

### Platform-neutral transport and query primitives in `@smartfood/shared`

Add pure helpers such as:

- `buildProductQuery(input)` → query string / `URLSearchParams` for catalogue
  list requests
- `createApiTransport({ baseUrl, fetchImpl? })` → `getJson(path)` that prefixes
  the base URL, checks HTTP status, and parses JSON

These helpers intentionally do **not** validate response bodies with Zod. DTO
TypeScript types remain compile-time contracts; runtime validation arrives with
the R2 versioned client.

Alternatives rejected: copying helpers into each app (keeps drift), and shipping
a full typed client now (conflicts with the R1/R2 boundary and #10/#11 split).

### Loading/error and formatter extraction without UX change

Move pure formatters (`formatPrice`, sort labels, confidence summaries, badge
builders) and small state helpers next to the feature that owns them, or into
`shared-ui`/`catalog` pure modules when both screens need them. Do not rename
user-visible copy or restyle controls while splitting files.

### Mobile navigation/state smoke without emulator

Represent the mobile catalogue flow as a pure state machine/helper covering:

- browsing catalogue with filter query changes
- opening a selected product detail
- closing detail and returning to catalogue

Cover that helper with Vitest. Keep Expo build/`tsc` and existing URL tests.
This satisfies the R1 mobile-smoke decision without device runners.

### Preserve decorative barcode affordance

The mobile shell may keep a non-functional barcode control as visual chrome.
Do not wire scanning, camera permissions, or a new barcode product flow in this
change.

## Risks / Trade-offs

- [Large mechanical move can break imports or Expo entry resolution] → Keep
  `App.tsx` / `main.tsx` as the public entry points and move code behind them in
  small typed modules with unit coverage for shared helpers first.
- [Temptation to redesign while splitting] → Treat visual diffs as regressions;
  only allow selector/test seams already introduced by #10.
- [Shared transport could accidentally grow into the R2 client] → Spec and tasks
  explicitly forbid runtime response schema validation and versioned client
  packaging in this change.
- [Mobile “navigation” unit smoke may feel weaker than device e2e] → Accept as
  the R1 gate; document that emulator coverage belongs to later client QA (R3+).

## Migration Plan

1. Land shared transport/query helpers with unit tests.
2. Introduce feature folders and move web modules while keeping behaviour.
3. Mirror the same boundaries on mobile and add navigation/state smoke tests.
4. Point shells at the new modules; confirm `test:unit`, `validate:mobile`,
   web build, and existing Playwright smoke still pass.
5. Rollback is a module revert: no schema or data migration is involved.

## Open Questions

- None blocking implementation. If Expo path aliases become awkward on Windows,
  prefer relative imports inside `apps/mobile` rather than adding a bundler
  plugin in this change.
