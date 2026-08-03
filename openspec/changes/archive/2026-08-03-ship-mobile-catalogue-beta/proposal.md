## Why

R3 (#17) требует mobile catalogue beta: быстрый выбор товара в магазине, тот же путь «поиск → фильтр → карточка → сравнение», один и тот же контракт данных с web, аналитика словарных событий и осмысленные loading/empty/error/stale-состояния. Сейчас Expo-приложение содержит поиск, фильтры и product detail overlay (архив `refactor-web-mobile-app-shells`), но без сравнения и без инструментирования; touch-targets и один-в-руке навигация тоже требуют явного прохода.

## What Changes

- Mobile получает screen сравнения: чекбокс на карточке, floating `ComparisonBar` внизу, `ComparisonScreen` в overlay поверх каталога. Сравнение читает данные через shared `buildComparisonRow`; цена/100 г — shared `computePricePerUnit`. Селекция ограничена 3 товарами (та же константа, что у web).
- Подключение к `@smartfood/shared/analytics`: `AnalyticsProvider` + `useAnalytics` на верхнем уровне `App.tsx`; installId — ephemeral (in-memory) для R3 beta, sessionId — при монтировании (обёртка над shared).
- Инструментированы: `session_started`, `search_performed` (debounced 300 мс), `product_opened` (source `list`/`compare`), `comparison_viewed(itemCount)`, `stale_data_shown(screen)` once per session, `store_link_clicked(retailerCode)`, `api_error(endpoint, status)` через централизованный wrapper.
- Улучшены состояния: явная стрик-полоса когда лучший оффер stale; empty/error/loading/network-offline-состояния; touch targets не меньше 44×44; `ComparisonBar` sticky в safe-area.
- Ковер тестами: comparison state и view-model, аналитика session/search/product/stale/store/error, navigation (открыть/закрыть compare), touch-targets check в StyleSheet.

## Capabilities

### New Capabilities

- `mobile-catalogue-beta`: сценарий mobile-беты «поиск → фильтр → карточка → сравнение 2–3 товаров» с индикатором свежести и confidence.
- `mobile-beta-analytics-instrumentation`: mobile клиент шлёт словарные события R3 в `/v1/events` через shared analytics client, без внешних SDK и без PII.

### Modified Capabilities

Нет: shared events + price-per-unit + comparison util не меняются.

## Impact

- `apps/mobile/src`: новые модули `analytics/`, `comparison/`, обновления `catalog/`, `navigation/`, `shared-ui/styles.ts` (compare bar + stale styles).
- `packages/shared`: без изменений.
- Roadmap stage: **R3**. Closes [#17](https://github.com/Hazyshades/SmartFood/issues/17); part of [#4](https://github.com/Hazyshades/SmartFood/issues/4).

## Non-goals

- Barcode-скан и permission flow (R4, отдельная задача).
- Persistent auth и sync между устройствами (R4).
- Полноценный offline-first mode и BackgroundFetch.
- Persistent installId (в R3 достаточно ephemeral; R4 добавит AsyncStorage/SecureStore).
- Web клиент — отдельный change `ship-web-catalogue-beta`.
- Usability отчёты — отдельный change `usability-beta-plan-and-baseline`.
