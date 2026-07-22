## 1. OpenSpec and contracts

- [x] 1.1 Finalize proposal/design/specs for `/v1` + SQL query + validated client
- [x] 1.2 Add Zod response schemas for product list/detail/card and core supporting DTOs used by clients

## 2. API versioning

- [x] 2.1 Set Nest global prefix `v1` and update API smoke/demo scripts to `/v1`
- [x] 2.2 Update web/mobile clients and docs for versioned paths

## 3. SQL catalogue query

- [x] 3.1 Replace in-memory sort/slice with Prisma/SQL `count` + ordered `skip/take`
- [x] 3.2 Implement DB ordering for `name_asc`, `protein_desc`, `price_asc`, and `relevance`(+q)
- [x] 3.3 Keep existing filters (city, retailers, flags, macros) composed before pagination
- [x] 3.4 Add/adjust API unit tests for query ordering/pagination behavior

## 4. Shared validated client

- [x] 4.1 Add `createCatalogueClient` (or equivalent) with `/v1` path helpers + Zod parse
- [x] 4.2 Point web/mobile `api` helpers at the validated client
- [x] 4.3 Add shared package tests for schema success/failure paths

## 5. Docs and verification

- [x] 5.1 Update architecture/local-demo/roadmap for #15 and R2 completion notes
- [x] 5.2 Run `npm run test:unit` and OpenSpec validate
- [x] 5.3 Commit/PR/merge; close #15 and epic #3 when criteria satisfied
