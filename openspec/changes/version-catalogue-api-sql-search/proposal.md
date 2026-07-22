## Why

После #12–#14 данные и второй ритейлер готовы, но catalogue API всё ещё без versioned prefix, а `ProductsService.list` грузит весь matching set в память и сортирует/пагинирует на Node. Web/mobile делят только thin transport без runtime DTO validation — это блокер критерия R2 про единый проверяемый client и SQL search/pagination.

## What Changes

- **BREAKING**: все публичные HTTP routes переезжают под `/v1` (cities, retailers, filters, products, data-health).
- Перенести фильтрацию + сортировку + offset pagination catalogue list в PostgreSQL/`count` + `findMany(skip/take)` (или эквивалентный SQL), без full in-memory sort/slice.
- Добавить runtime Zod schemas для ключевых catalogue DTO и typed shared client, который валидирует ответы.
- Перевести web/mobile/smoke на `/v1` + shared validated client.
- Зафиксировать error/versioning notes в docs; обновить roadmap (#15 / epic #3).

## Capabilities

### New Capabilities

- `versioned-catalogue-api`: Публичный catalogue API обслуживается под `/v1` с явной versioning policy для клиентов.
- `sql-catalogue-query`: Поиск, фильтры, сортировка и page/pageSize pagination catalogue list выполняются в PostgreSQL, а не полной загрузкой в память.

### Modified Capabilities

- `platform-neutral-api-transport`: shared client получает runtime response validation и versioned base path helpers (раньше явно запрещены в R1).

## Impact

- `apps/api` `main.ts`, products service/controller/query tests, smoke scripts
- `packages/shared` Zod DTO schemas + catalogue client
- `apps/web`, `apps/mobile` API clients/call sites
- `docs/architecture.md`, `docs/local-demo.md`, `docs/roadmap.md`
- Roadmap stage: **R2** / GitHub [#15](https://github.com/Hazyshades/SmartFood/issues/15)

## Non-goals

- Cursor-based infinite scroll (offset page/pageSize остаётся)
- GraphQL / OpenAPI codegen
- Auth, rate limiting, multi-version simultaneous serve (`/v0` compatibility shim)
- Scrapers / ingestion changes
