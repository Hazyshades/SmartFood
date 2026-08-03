## 1. Funnel report by client + time-to-detail

- [x] 1.1 Extend `events-report.ts` groupBy to break funnel + health by `client` (`web` | `mobile`); render nested JSON sections
- [x] 1.2 Compute median seconds from first `search_performed` to first `product_opened` per install, grouped by client
- [x] 1.3 Add `--format=csv` output: `client,step,events,uniqueInstalls,medianSecondsToDetail`
- [x] 1.4 Unit tests: aggregate + median computation over a fixed event fixture (JSON + CSV shape)

## 2. Docs

- [x] 2.1 `docs/product-analytics.md`: event catalog + baseline metric definitions (activation, search→detail, comparison_viewed_per_session, stale_rate, api_error_rate) with `TBD (fill after week 1)` placeholders
- [x] 2.2 `docs/usability-beta.md`: goals, participants, tasks (web + mobile), observation protocol, feedback channel, checklist for filling baseline after week 1
- [x] 2.3 `docs/local-demo.md`: document CSV format and per-client run recipe

## 3. Verification and handoff

- [x] 3.1 `npm --workspace @smartfood/api run test` passes offline
- [x] 3.2 `openspec validate --change usability-beta-plan-and-baseline --strict`
- [x] 3.3 Roadmap R3 note updated; PR links Closes #18, refs #4
