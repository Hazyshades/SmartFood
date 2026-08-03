# web-catalogue-beta Specification

## Purpose
TBD - created by archiving change ship-web-catalogue-beta. Update Purpose after archive.
## Requirements
### Requirement: Product-vs-product comparison for 2–3 items
Web SHALL allow the user to select between 2 and 3 catalogue products and view them side-by-side with per-column price (best offer + shared price-per-unit), macro block, flag rollup, and confidence state derived from the shared `buildComparisonRow` util.

#### Scenario: Selecting three products opens the comparison
- **WHEN** the user selects three cards
- **THEN** the comparison drawer opens with three columns whose rows come from the shared util, in the selection order

#### Scenario: Fourth selection is a silent no-op
- **WHEN** the user tries to select a fourth product
- **THEN** the selection stays at three, the fourth card's checkbox stays unchecked, and a tooltip explains the 3-item ceiling

### Requirement: Stale, empty, and error states are legible and accessible
The catalogue SHALL surface a stale-data banner when any visible best offer is stale, expose empty/error/loading states with the appropriate ARIA roles, and never present a spinner as the only feedback for a failed fetch.

#### Scenario: Stale banner
- **WHEN** the product list contains at least one product whose best offer has `freshness === "stale"`
- **THEN** the toolbar renders a stale-data banner naming the freshness state and offering a refresh action

#### Scenario: Empty result state announces itself
- **WHEN** the filtered list becomes empty
- **THEN** the empty state region has `aria-live="polite"` and describes whether the emptiness is caused by strict filters or the query

#### Scenario: Fetch error is announced
- **WHEN** the catalogue API fetch fails
- **THEN** the error region has `role="alert"`, shows the retry button with a keyboard-accessible handler, and does not show the skeleton grid indefinitely

### Requirement: Beta funnel events emitted from the same dictionary
Web SHALL emit funnel events using only the shared dictionary and SHALL wrap its API client so `api_error(endpoint, status)` is emitted exactly once per failed fetch, without recursion when the events endpoint itself fails.

#### Scenario: Search debounce dedups events
- **WHEN** the user types a query and pauses after 300 ms
- **THEN** exactly one `search_performed` event is enqueued for that pause, with `qLength` matching the trimmed input length

#### Scenario: Card click emits product_opened
- **WHEN** the user opens a product from the list
- **THEN** exactly one `product_opened` event is enqueued with `productId` and `source = "list"`

#### Scenario: Stale banner logged once per session
- **WHEN** the stale banner appears for the first time in a browser session
- **THEN** exactly one `stale_data_shown` event is enqueued; subsequent appearances in the same session do not enqueue duplicates

#### Scenario: API failure is captured but not recursive
- **WHEN** the products fetch fails with a 500
- **THEN** exactly one `api_error` event is enqueued for `/v1/products` with `status = 500`, and a subsequent failure of the events endpoint itself does not enqueue another `api_error`

