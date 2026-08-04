# mobile-catalogue-beta Specification

## Purpose
TBD - created by archiving change ship-mobile-catalogue-beta. Update Purpose after archive.
## Requirements
### Requirement: Product-vs-product comparison for 2–3 items
Mobile SHALL allow the user to select 2 to 3 catalogue products and view them in a comparison overlay whose rows come from the shared `buildComparisonRow` util, with the same price-per-unit, macro block, flag rollup, and confidence state as web.

#### Scenario: Selecting three products opens the comparison
- **WHEN** the user selects three cards
- **THEN** the ComparisonBar footer offers a "Compare" action that opens the comparison overlay with three columns whose rows come from the shared util, in the selection order

#### Scenario: Fourth selection is a silent no-op
- **WHEN** the user tries to select a fourth product
- **THEN** the selection stays at three and the fourth card's checkbox stays unchecked

### Requirement: Beta funnel events emitted from the same dictionary
Mobile SHALL emit funnel events using only the shared dictionary and SHALL wrap its API client so `api_error(endpoint, status)` is emitted exactly once per failed fetch, without recursion when the events endpoint itself fails.

#### Scenario: Card press emits product_opened
- **WHEN** the user opens a product from the list
- **THEN** exactly one `product_opened` event is enqueued with `productId` and `source = "list"`

#### Scenario: Stale banner logged once per session
- **WHEN** the mobile stale banner appears for the first time in a session
- **THEN** exactly one `stale_data_shown` event is enqueued; subsequent appearances in the same session do not enqueue duplicates

#### Scenario: API failure is captured but not recursive
- **WHEN** the products fetch fails with a 500
- **THEN** exactly one `api_error` event is enqueued for `/v1/products` with `status = 500`, and a subsequent failure of the events endpoint itself does not enqueue another `api_error`

### Requirement: One-hand touch surfaces
Every interactive touch surface in the mobile catalogue beta (cards, chips, retry buttons, comparison checkbox, ComparisonBar actions) SHALL be at least 44×44 points, verified in `styles` unit tests.

#### Scenario: Style contract enforces the minimum
- **WHEN** the styles unit test runs
- **THEN** every Pressable/Chip style with a defined size dimension reports a min height and min width ≥ 44

### Requirement: Navigation reducer covers three screens

The mobile catalogue navigation reducer SHALL model `catalogue`, `detail`, `compare`, `scan`, `saved`, `list`, and `preferences` screens, with pure functions to enter/leave `scan`, `compare`, `saved`, `list`, `preferences`, and to toggle selected product ids under the shared 3-item ceiling. Switching to any tab SHALL preserve `selectedProductIds` for later comparison. Opening scanner from any screen SHALL preserve `selectedProductIds` and return to `catalogue` on close.

#### Scenario: Scanner opens and closes without dropping selection
- **WHEN** the user selects two products, opens the barcode scanner via the header icon, then closes it
- **THEN** the navigation state returns to `catalogue` with the two selected product ids retained

#### Scenario: Tab switching keeps selection intact
- **WHEN** the user selects two products, opens the saved-tab, then returns to catalogue
- **THEN** the two selected product ids remain in state and the ComparisonBar reappears

#### Scenario: Enter and leave comparison keeps selection intact
- **WHEN** the user selects two products, opens comparison, then closes it
- **THEN** the navigation state returns to `catalogue` with the two selected product ids retained

