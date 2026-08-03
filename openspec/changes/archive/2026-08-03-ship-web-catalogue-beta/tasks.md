## 1. Web analytics wiring

- [x] 1.1 Add `apps/web/src/analytics/` with localStorage install storage, `AnalyticsProvider` + `useAnalytics` hook, session id per tab-load
- [x] 1.2 Wrap catalogue API client so failed fetches emit `api_error(endpoint, status)` exactly once per failure and rethrow
- [x] 1.3 Emit `session_started` once from the provider mount
- [x] 1.4 Debounced `search_performed(qLength, hasFilters)` after 300 ms of input silence
- [x] 1.5 `product_opened(productId, source)` on card click, `store_link_clicked(retailerCode)` on source URL clicks in detail/compare, `stale_data_shown(screen)` once per session when a stale banner is shown
- [x] 1.6 Unit tests for `stale_data_shown` de-dup, API-error wrapping, and search debounce

## 2. Comparison flow

- [x] 2.1 Add `apps/web/src/comparison/` with selection state (via shared `toggleComparisonSelection`), `ComparisonBar` footer, `ComparisonDrawer` overlay
- [x] 2.2 Render 2–3 products side-by-side using shared `buildComparisonRow`; show retailer/best offer + freshness, price + shared price-per-unit, БЖУ+ккал, flags present/absent, confidence roll-up
- [x] 2.3 Card checkbox is keyboard-accessible (Space/Enter), disabled with tooltip when selection is full, respects the shared 3-item ceiling silently
- [x] 2.4 Emit `comparison_viewed(itemCount)` on drawer open
- [x] 2.5 Unit tests: bar visibility gating (2–3), drawer rows match `buildComparisonRow`, ceiling enforcement, keyboard toggle

## 3. Stale/loading/empty/error polish

- [x] 3.1 Toolbar `StaleBanner` when any visible best offer has `freshness === "stale"` (uses shared `resolveOfferFreshness`)
- [x] 3.2 Error state gets `role="alert"`, empty state gets `aria-live="polite"`, retry button keeps focus after click
- [x] 3.3 Product card exposes freshness pill on card (fresh/stale/unknown) with observedAt tooltip
- [x] 3.4 Skeleton grid marked `aria-busy="true"` on the grid container while loading

## 4. Responsive + a11y

- [x] 4.1 Comparison drawer collapses to horizontal-scroll on `≤ 900px`; stacked columns on `≤ 520px`
- [x] 4.2 All actionable icons/buttons have `aria-label`; search input has `<label>` association (already present, re-verified)
- [x] 4.3 Focus outline visible on all interactive elements; no `outline: none` without a replacement

## 5. Verification and handoff

- [x] 5.1 `npm --workspace @smartfood/web run test` passes offline
- [x] 5.2 `openspec validate --change ship-web-catalogue-beta --strict`
- [x] 5.3 Roadmap R3 note updated; PR links Closes #16, refs #4
