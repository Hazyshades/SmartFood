# mobile-preferences-applied-to-catalogue Specification

## Purpose
TBD - created by archiving change mobile-local-preferences-and-lists. Update Purpose after archive.
## Requirements
### Requirement: Preferences seed default catalogue filters at launch

On cold app start after `LocalStore` has loaded, `CatalogueApp` SHALL initialize `selectedRetailers` and `excludeFlags` from persisted `Preferences.retailerCodes` and `Preferences.excludeFlags`. Once initialized, subsequent user tweaks SHALL be session-local and MUST NOT auto-persist unless the user taps «Сделать по умолчанию» on the preferences screen.

#### Scenario: Persisted preferences apply on next launch
- **WHEN** the user sets preferences `{ retailerCodes: ["pyaterochka"], excludeFlags: ["palm_oil"] }`, taps save, and relaunches the app
- **THEN** the catalogue opens with «Пятёрочка» retailer chip active and «palm oil» flag excluded from the very first `products.getProducts` call

#### Scenario: Session tweak does not overwrite preferences
- **WHEN** on catalogue screen the user toggles an extra retailer chip
- **THEN** the chip becomes active in-session, but `Preferences.retailerCodes` in `LocalStore` remains unchanged until the user opens preferences and saves

### Requirement: Preferences updates emit only aggregate analytics

The `preferences_updated` event SHALL carry only `{ retailerCount, excludeFlagCount, hasMaxPrice }` and MUST NOT include per-retailer codes, per-flag keys, or the numeric price value.

#### Scenario: Saving preferences leaks no values
- **WHEN** the user saves preferences with `{ retailerCodes: ["pyaterochka", "kuper"], excludeFlags: ["palm_oil"], maxPricePerUnit: 200 }`
- **THEN** the emitted `preferences_updated` event has props `{ retailerCount: 2, excludeFlagCount: 1, hasMaxPrice: true }` and no other fields

