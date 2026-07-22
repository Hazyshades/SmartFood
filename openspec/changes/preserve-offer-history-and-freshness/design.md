## Context

`ingestCatalog` upserts `ProductOffer` and appends `RawProductSnapshot`, but the previous price/availability disappears on update. Clients receive `observedAt` without a freshness interpretation. #13 asks for history, gates, freshness, and confidence; this change deliberately ships only history + freshness.

## Goals / Non-Goals

**Goals**
- Keep a queryable observation history for price/availability.
- Derive `fresh | stale | unknown` for API offers from `observedAt` + configurable max age.
- Keep current-offer upsert semantics from #12.

**Non-Goals**
- Publish/block quality gates.
- Confidence semantic rewrite.
- Hiding stale offers from list results.
- Versioned `/v1` transport.

## Decisions

1. **Separate `OfferObservation` table** instead of treating raw snapshots as the price trail.
   - Raw snapshots store full retailer payloads and are awkward for price charts/diffs.
   - Observation rows mirror current offer commercial fields and link to `IngestionRun`.

2. **Append observation on every successful offer upsert** (create and update).
   - First import creates current offer + first observation.
   - Re-import with new price updates current offer and appends another observation.
   - Identical re-import still appends an observation (provenance of the run) while keeping one current offer.

3. **Freshness is derived at read time**, not stored on `ProductOffer`.
   - Avoid stale denormalized status after wall-clock passes.
   - Default SLO: `OFFER_FRESHNESS_MAX_AGE_HOURS=72` (overridable via env).
   - Missing/invalid `observedAt` → `unknown`.

4. **Additive DTO field** `freshness` on `ProductOfferDto`.
   - Existing clients ignore unknown fields; web shows a short label.
   - No breaking route/version change in this slice.

## Risks / Trade-offs

- [History growth] → Every ingest appends observations; acceptable for R2 fixture/demo volumes. Later add retention.
- [Identical imports create duplicate observations] → Intentional run provenance; dedupe-by-hash can come later if needed.
- [Clients may ignore freshness] → Web detail shows it; hiding/filtering deferred.

## Migration Plan

1. Add `OfferObservation` model + indexes.
2. No backfill required for correctness of current offers; history starts from next imports.
3. Optional later backfill from snapshots is out of scope.

## Open Questions

- Exact production SLO may change after retailer scheduling exists; 72h is an explicit starting default documented in `.env.example`.
