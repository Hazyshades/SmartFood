## 1. Mobile analytics wiring

- [x] 1.1 Add `apps/mobile/src/analytics/` with in-memory install storage, `AnalyticsProvider` + `useAnalytics` hook, sessionId per app launch
- [x] 1.2 Wrap catalogue API client so failed fetches emit `api_error(endpoint, status)` exactly once per failure and rethrow
- [x] 1.3 Emit `session_started` once from the provider mount
- [x] 1.4 Debounced `search_performed(qLength, hasFilters)` after 300 ms of input silence
- [x] 1.5 `product_opened(productId, source)` on card press, `store_link_clicked(retailerCode)` on source URL press in detail/compare, `stale_data_shown(screen)` once per session when a stale banner is shown
- [x] 1.6 Unit tests for `stale_data_shown` de-dup, API-error wrapping, and search debounce

## 2. Comparison flow

- [x] 2.1 Extend `catalogue-navigation` with `compare` screen + `selectedProductIds` state and pure `enterComparison` / `leaveComparison` / `toggleComparisonSelection` (uses shared reducer)
- [x] 2.2 Add `apps/mobile/src/comparison/` with `ComparisonBar` sticky footer and `ComparisonScreen` overlay
- [x] 2.3 Render 2–3 products as vertical column-cards using shared `buildComparisonRow` (Цена + price-per-unit, БЖУ+ккал, Флаги, Confidence)
- [x] 2.4 Card checkbox is a Pressable ≥ 44×44 pt, disabled at ceiling with an accessibility label; respects shared 3-item ceiling silently
- [x] 2.5 Emit `comparison_viewed(itemCount)` on screen open
- [x] 2.6 Unit tests: navigation reducer add/close compare, bar visibility gating (2–3), ceiling enforcement, view-model rows

## 3. Stale/loading/empty/error polish

- [x] 3.1 Stale banner shown when any visible best offer has `freshness === "stale"` (uses shared `resolveOfferFreshness`)
- [x] 3.2 Empty state (filtered / no results / no data) has distinct copy; error state exposes retry Pressable ≥ 44×44 pt
- [x] 3.3 Product card shows freshness pill on card

## 4. Touch targets + safe area

- [x] 4.1 All Pressable/Chip touch surfaces ≥ 44×44 pt (verified by StyleSheet unit test)
- [x] 4.2 `ComparisonBar` respects bottom safe area (via SafeAreaView + padding)

## 5. Verification and handoff

- [x] 5.1 `npm --workspace @smartfood/mobile run test` passes offline
- [x] 5.2 `openspec validate --change ship-mobile-catalogue-beta --strict`
- [x] 5.3 Roadmap R3 note updated; PR links Closes #17, refs #4
