# mobile-beta-analytics-instrumentation Specification

## Purpose
TBD - created by archiving change mobile-local-preferences-and-lists. Update Purpose after archive.
## Requirements
### Requirement: Local-first user actions emit new PII-free events

`packages/shared` events dictionary SHALL add `saved_toggled`, `shopping_list_item_added`, `shopping_list_item_checked`, and `preferences_updated`. Each event's props SHALL be limited to the flags and aggregate counts listed in this spec and MUST NOT carry product ids, EAN codes, item titles, retailer codes, flag keys, or numeric price values.

#### Scenario: saved_toggled carries only the action
- **WHEN** the user taps the save action on a product card
- **THEN** exactly one `saved_toggled` event is enqueued with props `{ action: "save" }` and no `productId` field

#### Scenario: shopping_list_item_added carries only origin flag
- **WHEN** the user adds a shopping-list item bound to a catalogue product
- **THEN** the emitted event has props `{ hasProductId: true }` and no `productId`, `title`, or `note`

#### Scenario: preferences_updated carries only aggregate counts
- **WHEN** the user saves preferences with 2 retailers, 1 excluded flag, and a max price
- **THEN** the emitted event has props `{ retailerCount: 2, excludeFlagCount: 1, hasMaxPrice: true }` and no other fields

