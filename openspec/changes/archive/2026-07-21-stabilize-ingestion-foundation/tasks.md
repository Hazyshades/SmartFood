## 1. Shared path contract

- [x] 1.1 Add a dependency-free Python resolver for repository discovery, data-root precedence, relative-path resolution, and per-user runtime directories.
- [x] 1.2 Add unit coverage for resolver precedence, CWD independence, and profile locations.

## 2. Scraper and export entrypoints

- [x] 2.1 Route the Пятёрочка product scraper through the path contract, add `--data-root`, and align its default output and profile locations.
- [x] 2.2 Route Korotko fetch/category/catalog entrypoints through the shared data-root contract while retaining existing `--workspace` compatibility.
- [x] 2.3 Remove CWD-dependent path resolution from Korotko validation and backfill entrypoints.
- [x] 2.4 Make Korotko supervisor browser profile and Edge executable defaults portable without changing explicit overrides.

## 3. Ingestion contract and developer guidance

- [x] 3.1 Expose and test the TypeScript default source paths used by adapters so the fixture contract cannot drift.
- [x] 3.2 Replace machine-specific configuration examples and document the default and external `SMARTFOOD_DATA_ROOT` workflows.
- [x] 3.3 Add a documented, offline foundation-check command that combines Python and ingest contract tests.

## 4. Regression verification

- [x] 4.1 Add entrypoint smoke coverage from a non-repository working directory without network, browser, database, or fixture writes.
- [x] 4.2 Run targeted Python and TypeScript checks, inspect the working tree, and resolve regressions.
