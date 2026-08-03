# Product analytics

This reference defines the beta event vocabulary and the baseline metrics that will be populated after the first week of real usage.

## Context

Events are anonymous product-usage records sent by web and mobile clients to `POST /v1/events`. `installId` is used only for aggregate distinct-install calculations; event props must not contain PII.

## Event catalogue

| Event | Purpose | Props | When emitted |
| --- | --- | --- | --- |
| `session_started` | Measures an active client session. | None. | Once when the analytics provider mounts. |
| `search_performed` | Measures catalogue-search intent. | `qLength`, `hasFilters`. | Once after 300 ms of input silence when the query is non-empty. |
| `product_opened` | Measures entry into a product detail view. | `productId`, `source` (`list` or `compare`). | When a product card or comparison row is opened. |
| `comparison_viewed` | Measures use of the comparison decision aid. | `itemCount`. | When the comparison drawer or screen opens. |
| `stale_data_shown` | Detects when a user sees out-of-date catalogue data. | `screen`. | The first time a stale-data banner appears on a screen during a session. |
| `store_link_clicked` | Measures handoff to a retailer. | `retailerCode`. | When a source URL is clicked from product detail or comparison. |
| `api_error` | Measures failed catalogue API calls. | `endpoint`, `status`. | Once for every failed catalogue API call; never for the events endpoint itself. |

## Baseline metrics

All values remain **TBD (fill after week 1)** until the first seven-day beta report has been reviewed.

| Metric | Baseline value | Explicit formula |
| --- | --- | --- |
| Activation | TBD (fill after week 1) | `COUNT(DISTINCT installId WHERE name = 'search_performed') / COUNT(DISTINCT installId WHERE name = 'session_started')` |
| Search → detail | TBD (fill after week 1) | `MEDIAN(MIN(product_opened.occurredAt) - MIN(search_performed.occurredAt) BY installId, client)` for installs that have both events; report in seconds. |
| `comparison_viewed_per_session` | TBD (fill after week 1) | `COUNT(DISTINCT installId WHERE name = 'comparison_viewed') / COUNT(DISTINCT installId WHERE name = 'session_started')` |
| `stale_rate` | TBD (fill after week 1) | `COUNT(name = 'stale_data_shown') / COUNT(name = 'session_started')` |
| `api_error_rate` | TBD (fill after week 1) | `COUNT(name = 'api_error') / COUNT(name = 'session_started')` |

Use `npm run report:events -- --days=7 --format=csv` to obtain the funnel rows by `all`, `web`, and `mobile`; JSON output also includes the health counters and time-to-detail medians.

### Synthetic runs

`npm run synth:events -- --dry-run --format=csv --installs=30` prints a deterministic funnel report from an in-memory fixture — useful for demoing the report shape without a database. Loading synthetic events into the database uses the same script without `--dry-run`; every row it inserts carries the `synthetic-` install-id prefix and MUST be purged with `npm run synth:events -- --purge --skip-insert --no-report` before the seven-day beta window starts, so baseline values in the table above are only ever filled from real usage.
