# mobile-local-persistence Specification

## Purpose
TBD - created by archiving change mobile-local-preferences-and-lists. Update Purpose after archive.
## Requirements
### Requirement: Local data survives app restart without a network round-trip

Mobile client SHALL persist saved products, shopping list items, preferences, and the install id under versioned keys `smartfood:v1:*` via a `LocalStore` adapter that reads and writes without hitting any network. A cold app start SHALL restore the last written state before any API request is issued.

#### Scenario: Restart restores saved products and list items
- **WHEN** the user saves a product and adds a shopping list item, then the app is force-quit and relaunched
- **THEN** on cold start `SavedScreen` shows the same product and `ShoppingListScreen` shows the same item, without any `fetch` to the SmartFood API

#### Scenario: Install id is persisted across launches
- **WHEN** the app is launched, an install id is generated, then the app is force-quit and relaunched
- **THEN** the second launch reads the same install id from `LocalStore` (`smartfood:v1:install-id`) and does not generate a new one

### Requirement: Corrupted local values fail closed, not crash

`LocalStore.read` SHALL validate the deserialized JSON against a zod schema; a schema mismatch or JSON parse error SHALL return `null` (as if the key was empty) and SHALL NOT throw or log the raw value.

#### Scenario: Truncated JSON returns null
- **WHEN** the underlying AsyncStorage entry is truncated to invalid JSON
- **THEN** `LocalStore.read` resolves to `null` without throwing, and the screen renders its empty state

#### Scenario: Schema drift returns null and is fixed on next write
- **WHEN** the stored value passes JSON.parse but fails zod validation (e.g., missing `savedAt`)
- **THEN** `LocalStore.read` resolves to `null`, and the next `write` overwrites the entry with the new schema

### Requirement: No hidden network transmission of local data

Local data (saved products, shopping list, preferences, install id) SHALL never be sent to the SmartFood API or any other server without explicit user opt-in. This change SHALL NOT wire any `fetch` or SDK call that transmits `SavedProduct`, `ShoppingListItem`, or `Preferences` bodies.

#### Scenario: Grep audit finds no covert send
- **WHEN** grepping `apps/mobile/src` for `SavedProduct`, `ShoppingListItem`, and `Preferences` usages
- **THEN** none appears inside a `fetch`, `catalogue.*`, or analytics `props` payload — analytics only emits aggregate counts

