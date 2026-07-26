## 1. OpenSpec and contracts

- [x] 1.1 Finalize proposal/design/specs; `openspec validate --change add-catalogue-events-contract`
- [x] 1.2 Add event dictionary + event/envelope Zod schemas to `@smartfood/shared` with unit tests (unknown name, extra top-level fields, batch size bounds)

## 2. Events endpoint and storage

- [x] 2.1 Add Prisma model + migration for `events` (unique `eventId`, index on `name, occurredAt`, jsonb `props`)
- [x] 2.2 Implement `POST /v1/events` controller/service: envelope validation, per-item accept/reject, `202` with `accepted/duplicates/rejected`
- [x] 2.3 Ensure idempotency on duplicate `eventId` (unique-violation path covered by unit test)
- [x] 2.4 Confirm no IP/PII persisted (schema strict/strip test + service test)

## 3. Funnel report

- [x] 3.1 Add report script (search → product_opened → store_link_clicked funnel, stale/error counters, period filter)
- [x] 3.2 Document the run command in docs/local-demo.md

## 4. Price-per-unit util

- [x] 4.1 Implement shared util (`г/кг/мл/л/шт`, decimal comma, null on unparsable/zero) + unit tests
- [x] 4.2 Export from `@smartfood/shared` index for web/mobile consumption

## 5. Verification and handoff

- [x] 5.1 Run `npm run test:unit` (shared + api) offline
- [x] 5.2 `openspec validate --change add-catalogue-events-contract`
- [x] 5.3 Commit/PR; link Part of #18, refs #16 #17 #33; roadmap R3 notes updated
