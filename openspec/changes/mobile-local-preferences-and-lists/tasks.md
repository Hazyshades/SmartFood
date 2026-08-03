## 1. LocalStore adapter

- [x] 1.1 Add `apps/mobile/src/local-store/local-store.ts` with `LocalStore` interface, versioned key builder, per-key FIFO write queue
- [x] 1.2 Add `createAsyncStorageLocalStore()` in `apps/mobile/src/local-store/async-storage.ts` (dynamic import of `@react-native-async-storage/async-storage`)
- [x] 1.3 Add `createInMemoryLocalStore()` in `apps/mobile/src/local-store/memory.ts` for tests and web preview
- [x] 1.4 Add `LocalStoreProvider` React context in `apps/mobile/src/local-store/context.tsx`
- [x] 1.5 Add `@react-native-async-storage/async-storage` to `apps/mobile/package.json`
- [x] 1.6 Unit tests: FIFO write queue, corrupted JSON returns null, schema mismatch returns null, `write` persists then `read` returns

## 2. Persistent install id

- [x] 2.1 Refactor `install-storage.ts` to accept a `LocalStore` and read/write `smartfood:v1:install-id`
- [x] 2.2 `AnalyticsProvider` resolves install id via LocalStore before enqueuing `session_started`
- [x] 2.3 Test that second `AnalyticsProvider` mount reuses the id (mock LocalStore)

## 3. Saved products

- [x] 3.1 Add `apps/mobile/src/saved/model.ts` with `SavedProduct` zod schema, `SavedList` schema, and pure `toggleSaved(list, product)`
- [x] 3.2 Add `SavedProvider` React context with `save/unsave/list` operations, backed by LocalStore
- [x] 3.3 Add `SavedScreen.tsx`: list of saved products, «Удалить» action, empty state, timestamp
- [x] 3.4 Wire `Save` action on `ProductCard` and `ProductDetail`
- [x] 3.5 Emit `saved_toggled({ action })`
- [x] 3.6 Unit tests: `toggleSaved` add/remove, snapshot preserved when product later disappears from catalogue

## 4. Shopping list

- [x] 4.1 Add `apps/mobile/src/shopping-list/model.ts` with `ShoppingListItem` schema and pure `addItem/removeItem/toggleChecked/clearChecked`
- [x] 4.2 Add `ShoppingListProvider` React context backed by LocalStore
- [x] 4.3 Add `ShoppingListScreen.tsx`: list with checkboxes ≥ 44×44, unchecked counter, «Отметить всё купленным» button, add-item input (product-bound or ad-hoc)
- [x] 4.4 Wire «Add to list» from `ProductDetail`
- [x] 4.5 Emit `shopping_list_item_added({ hasProductId })` and `shopping_list_item_checked({ checked })`
- [x] 4.6 Unit tests: add/remove/toggle-check idempotency, counter recomputation

## 5. Preferences

- [x] 5.1 Add `apps/mobile/src/preferences/model.ts` with `Preferences` zod schema and default value
- [x] 5.2 Add `PreferencesProvider` React context backed by LocalStore
- [x] 5.3 Add `PreferencesScreen.tsx`: retailer chips, exclude-flag chips, `maxPricePerUnit` number input, «Сделать по умолчанию» button
- [x] 5.4 `CatalogueApp` initializes `selectedRetailers` and `excludeFlags` from Preferences on first render
- [x] 5.5 Emit `preferences_updated({ retailerCount, excludeFlagCount, hasMaxPrice })` only on explicit save
- [x] 5.6 Unit tests: default preferences produce empty filters; session tweak does NOT persist; save produces aggregate event

## 6. Navigation and bottom tab bar

- [x] 6.1 Extend `catalogue-navigation` with screens `saved`, `list`, `preferences`; pure enter/leave functions preserve `selectedProductIds`
- [x] 6.2 Add `apps/mobile/src/shared-ui/BottomTabBar.tsx` with 4 tabs (catalog/saved/list/preferences), touch targets ≥ 44×44
- [x] 6.3 Wire tabs in `App.tsx` / `CatalogueApp.tsx`

## 7. Sync boundary (types only)

- [x] 7.1 Add `apps/mobile/src/local-store/migration.ts`: `LocalSnapshot` shape + `export/import` interface stubs with `throw new Error("opt-in sync is R5+ scope")` and TODO comment linking future issue

## 8. Shared events

- [x] 8.1 Extend `productEventNames` with 4 new names and props zod schemas in `packages/shared/src/events/schema.ts`
- [x] 8.2 Update events schema unit tests to cover the new props (aggregate-only, no PII)

## 9. Verification and handoff

- [x] 9.1 `npm --workspace @smartfood/shared run test`, `@smartfood/mobile run test` pass offline
- [x] 9.2 Grep audit: no `fetch(` on `SavedProduct`/`ShoppingListItem`/`Preferences` payloads
- [x] 9.3 `openspec validate --change mobile-local-preferences-and-lists --strict`
- [x] 9.4 Roadmap R4 note updated; PR links Closes #20, refs #5
