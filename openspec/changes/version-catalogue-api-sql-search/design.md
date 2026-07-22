## Context

Current catalogue list path:

1. Prisma `findMany(where)` loads **all** matching products + relations for the city.
2. Optional SQL `to_tsvector` search only narrows IDs, then still loads the filtered set fully.
3. Sort + `slice` happen in Node.
4. Controllers are unversioned (`/products`, `/cities`, ...).
5. Shared package already has Zod + thin `createApiTransport` that intentionally skips response validation (R1 boundary).

## Goals / Non-Goals

**Goals:**

- Global `/v1` prefix for Nest public API.
- SQL/Prisma-side sort + count + skip/take for list.
- Keep existing query params (`cityId`, `page`, `pageSize`, `q`, flags, retailers, macros, `sort`).
- Runtime-validated shared catalogue client used by web/mobile.
- Offline unit tests for query builder/order mapping and schema validation.

**Non-Goals:**

- Dual-running unversioned routes.
- Cursor pagination.
- Changing DTO field names (additive schemas only).
- Full OpenAPI publication.

## Decisions

### 1. Hard cutover to `/v1` via Nest global prefix

`app.setGlobalPrefix("v1")` in `main.ts`. Clients and smoke use `/v1/...`.

Alternative rejected: URI versioning module with parallel unversioned routes — extra surface for a pre-public API.

### 2. Keep offset pagination semantics

Response shape stays `{ items, page, pageSize, total }`. `total` from `prisma.product.count({ where })`. Page items from `findMany({ where, orderBy, skip, take, include })`.

### 3. Map sorts to Prisma/SQL

- `name_asc` → `orderBy: { name: "asc" }`
- `protein_desc` → `orderBy: { nutrition: { proteinPer100g: "desc" } }`
- `price_asc` → order by related offer min price for `cityId` via Prisma orderBy on offers or raw SQL join; prefer Prisma `offers: { _count }` is wrong — use raw SQL subquery or `orderBy: { offers: { _min: { priceValue: "asc" } } }` if supported. Prisma supports `orderBy: { offers: { _min: { priceValue: "asc" } } }` on to-many in recent Prisma — verify; else `$queryRaw` IDs then fetch.

Fallback if `_min` unsupported: two-step — SQL select ids ordered by `MIN(price)` then `findMany({ where: { id: { in } }, ...})` preserving order.

- `relevance` with `q` → `ts_rank` order in SQL; without `q` → stable `name asc`.

Search: combine FTS + ILIKE as today, but return ordered page of ids with LIMIT/OFFSET rather than all ids.

### 4. Shared runtime schemas + catalogue client

Add `packages/shared/src/api/schemas.ts` (Zod) mirroring DTO shapes and `createCatalogueClient({ baseUrl })` that:
- prefixes paths with `/v1`
- uses transport
- parses with Zod (`safeParse` → throw typed error)

Web/mobile `api()` becomes thin wrappers over catalogue client methods or generic `getValidated`.

### 5. Error format

Keep Nest default HTTP exceptions. Document that non-2xx throw from client with status + path; invalid payload throws validation error. No new envelope required for #15.

## Risks / Trade-offs

- [price_asc SQL complexity] → Isolate order-id query; add unit/integration coverage.
- [Breaking path for local bookmarks/scripts] → Update smoke/docs; no unversioned shim.
- [Zod drift vs TS interfaces] → Derive types from Zod where practical (`z.infer`) for card/list responses.
- [FTS rank + filters] → Apply same Prisma where on id page or express filters in SQL carefully; prefer: compute candidate where in Prisma count/findMany, and for relevance+q use raw SQL that embeds id filter or post-filter page (acceptable if q selects limited ids first).

## Migration Plan

1. Land schemas/client + `/v1` prefix + client path updates together.
2. Replace in-memory sort/page with SQL/Prisma pagination.
3. Update smoke/docs/roadmap; close #15 and epic #3 if criteria met.
4. Rollback: revert prefix/client paths and restore memory pagination.

## Open Questions

- None blocking: offset pagination and hard `/v1` cutover are fixed by issue criteria.
