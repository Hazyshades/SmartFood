## 1. Schema and migration

- [x] 1.1 Add `IngestionRun` model and `ingestionRunId` relations on `RawProductSnapshot` / `ProductOffer`
- [x] 1.2 Add `@@unique([productId, cityId, retailerCode])` on `ProductOffer`
- [x] 1.3 Create Prisma migration with pre-step that dedupes existing offers (keep newest `observedAt`) before applying the unique constraint
- [x] 1.4 Apply migration on a locally seeded database and confirm it succeeds without manual SQL

## 2. Shared idempotent writer

- [x] 2.1 Extract catalogue persistence from `prisma/seed.ts` into an api-side shared writer module (Prisma-backed; ingest package stays Prisma-free)
- [x] 2.2 Implement `IngestionRun` lifecycle: create `running`, finalize `succeeded`/`failed` with summary counts and error message
- [x] 2.3 Upsert product, source link, nutrition, ingredients, flags, and current offer by the locked offer key; append snapshots linked to the run
- [x] 2.4 Remove table-wide `rawProductSnapshot.deleteMany({})` and `productOffer.deleteMany({})` from all import paths

## 3. Seed thin wrapper and ingest entrypoint

- [x] 3.1 Reduce `seed.ts` to reference-data upserts + shared writer invocation on default adapters/fixtures
- [x] 3.2 Add documented non-interactive ingest command/npm script (default name `ingest:catalog`) that imports fixtures or `SMARTFOOD_DATA_ROOT`
- [x] 3.3 Ensure seed and ingest command share adapter loading and writer code paths
- [x] 3.4 Update `docs/architecture.md` and `docs/local-demo.md` for the seed/ingest split

## 4. Verification

- [x] 4.1 Add api/unit tests proving two identical imports do not duplicate current offers and do create distinct runs/snapshots
- [x] 4.2 Run `npm run demo:prepare` twice on the same database and assert offer counts stay stable while runs accumulate
- [x] 4.3 Run `npm run test:unit` and `npm run demo:verify`
- [x] 4.4 Validate OpenSpec change: `openspec validate idempotent-production-ingestion --strict`
