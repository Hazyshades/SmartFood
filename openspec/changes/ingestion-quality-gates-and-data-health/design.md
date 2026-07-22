## Context

После #12/#13-partial: idempotent writer +  + API freshness.  stores counts but no quality verdict. Nutrition helpers mark any 5ka macro as .

## Goals / Non-Goals

### Goals
- Persist a machine-readable quality report + gate on each run.
- Make nutrition confidence honest for partial data and conflicts.
- Expose  for operators/CI smoke.

### Non-Goals
- Blocking publish pipeline / approval workflow
- Historical gate recompute backfill beyond current offers snapshot
- Changing filter trust list (/)

## Decisions

1. **Soft gates on **
   - Add  () and  JSON.
   - Failed exceptions still set run ; gate applies mainly to completed imports.
   - Thresholds (defaults):  if imported products == 0;  if ingredients coverage < 0.5 or any-nutrition coverage < 0.3; else .

2. **Honest nutrition confidence**
   - : no macros
   - : 1–2 of protein/fat/carbs OR text-extracted nutrition
   - : protein+fat+carbs all present from structured extraction (kcal optional)
   - : merge finds disagreeing non-null macros beyond epsilon
   - Shared helper used by 5ka/text/merge paths; Korotko confirmed only if complete after normalize

3. **Data-health endpoint**
   - 
   - Returns freshness histogram, coverage ratios, per-retailer breakdown, latest ingestion runs with gates.
   - Freshness uses existing  / .

## Risks / Trade-offs

- Demo fixtures may be old → high stale ratio is expected; do not fail runs solely on stale%.
- Tightening confidence may reduce products passing strict filters — correct and desirable.
-  as JSON keeps migration simple; typed DTO at API edge.

## Migration Plan

- Additive Prisma migration for  + .
- No backfill required; old runs remain null/absent fields defaulted in API as unknown.
