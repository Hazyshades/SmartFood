## Context

SmartFood has a repository-root data layout: `pyaterochka/product_result.json` is consumed by the TypeScript adapter and Prisma seed, while `Korotko/out` is consumed as the Kuper export. The current seed falls back to the repository root, but `.env.example` overrides it with a retired absolute path. Several Python scripts resolve defaults from the process working directory; the Пятёрочка producer therefore writes `5ka_product_result.json` outside the fixture contract by default. Korotko has partial workspace support, but validation, backfill, and the supervisor still contain CWD or Windows-machine assumptions.

The owner prioritizes working scraper and ingestion behavior. Historical browser-profile cleanup is intentionally not a delivery blocker for this change.

## Goals / Non-Goals

**Goals:**

- Make the logical data root deterministic for Python scripts, TypeScript ingest, and seed.
- Ensure a default Пятёрочка run writes the same fixture path that ingestion reads.
- Keep browser state outside the repository by default while preserving explicit CLI overrides.
- Make supported Python entrypoints resolve relative data paths from their source-defined root rather than the caller's CWD.
- Add offline regression coverage for path resolution, CLI defaults, imports, and the fixture-to-adapter contract.
- Document one supported local configuration path.

**Non-Goals:**

- Rewriting Git history or rotating historical browser sessions.
- Running a live scraper, changing retailer APIs, or guaranteeing a particular anti-bot outcome.
- Rebuilding or changing the historical Korotko export's nutrition quality.
- Changing the seed's snapshot/offer replacement semantics, database schema, web UI, or mobile UI.

## Decisions

### Canonical data-root contract

The data root SHALL be a directory containing the familiar repository-relative paths `pyaterochka/` and `Korotko/`. It is selected in this order:

1. An existing explicit root option (`--workspace` in Korotko and a new `--data-root` in the Пятёрочка entrypoint).
2. `SMARTFOOD_DATA_ROOT` when it is non-empty.
3. The repository root derived from the executing script's location.

All relative catalog, output, report, and fixture paths SHALL resolve below that root. Explicit absolute paths remain supported. This makes existing automation portable without requiring a project-specific path in `.env`.

Using `Path.cwd()` as an implicit root is rejected because the same command behaves differently when launched from another directory.

### Shared Python resolver

Introduce a small dependency-free Python path utility at the repository root. Entry points add the repository root to `sys.path` from `__file__` before importing it, allowing both `python path/to/script.py` and `python -m Korotko...` to work from any CWD.

The utility owns: repository-root discovery, root precedence, relative-path resolution, and an OS-appropriate per-user runtime directory. Existing Korotko `--workspace` flags stay valid for compatibility; their default behavior delegates to the shared resolver instead of duplicating logic.

An alternative of separate ad-hoc helpers in every script was rejected because it would let the fixture and scraper contracts drift again.

### Browser runtime locations and optional Edge launch

Default persistent profiles SHALL live under an OS-user runtime location such as `%LOCALAPPDATA%/SmartFood` on Windows and a user-local state directory elsewhere, not under either the repository or data root. `--profile-dir` and `--edge-user-data-dir` remain higher-priority explicit overrides.

The supervisor SHALL not ship a machine-specific Edge executable path as its default. It will accept an explicit path and otherwise use environment/PATH discovery with a clear error only when `--start-edge` actually requires it. This avoids breaking CDP-based workflows that do not launch Edge.

### Fixture producer/consumer alignment

The Пятёрочка scraper's default output becomes `<data-root>/pyaterochka/product_result.json`; it creates the parent directory before writing. `createDefaultAdapters(dataRoot)` and seed retain that same canonical path. A caller that needs an alternate artifact can continue supplying an explicit `--output` path.

This choice intentionally makes a default live export update the sample consumed by a local seed. Documentation will state that behavior and show an explicit alternative-output command for experiments.

### Offline validation boundary

Regression checks SHALL not call retailer endpoints, launch a browser, require a database, or mutate the tracked fixture. They validate resolver precedence and CWD independence, CLI default paths, import/`--help` smoke behavior, and adapter consumption of the canonical fixture. Existing ingest tests remain the parser-level validation.

## Risks / Trade-offs

- [A default live export can update a tracked sample] → Document the behavior and preserve `--output` for disposable data roots.
- [External data roots may not contain both retailer directories] → Fail at the consumer with a precise missing-path error rather than silently falling back to another root.
- [Browser executable discovery differs by platform] → Keep explicit CLI and environment overrides; exercise discovery only for the opt-in Edge launch.
- [Broad refactoring of every historical utility increases risk] → Limit changes to executable entrypoints and path-dependent validators/backfill, protected by focused tests.

## Migration Plan

1. Add the resolver and tests without changing existing explicit CLI paths.
2. Route entrypoints through it and change only implicit defaults to the canonical contract.
3. Replace the absolute example configuration with an optional, documented override.
4. Run Python and TypeScript offline checks from both repository root and a different CWD.
5. Roll back by reverting the change; callers using explicit absolute paths retain their previous behavior throughout.

## Open Questions

- None blocking implementation. The first live refresh remains an operator action and is intentionally outside automated validation.
