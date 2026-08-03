## Why

R3 (#16) обещает web catalogue beta: пользователь ищет продукт, оценивает цену/свежесть, открывает карточку и сравнивает 2–3 товара, при этом видит источник и уровень доверия. Ранее уже был fixture-каталог с фильтрами и product detail (архив `refactor-web-mobile-app-shells`), но без сравнения, без инструментирования аналитики и с бедным набором stale/error-состояний. R3 закрывает этот разрыв на web-стороне, используя shared analytics + comparison utils (см. change `add-catalogue-events-contract` + новые exports `@smartfood/shared/analytics|comparison`).

## What Changes

- Добавляется web-модуль сравнения: выбор до 3 товаров чекбоксом на карточке каталога, панель selection в footer, `ComparisonDrawer` с side-by-side колонками (имя/бренд/упаковка, best offer + retailer + freshness, цена/100 г из shared util, БЖУ+ккал, флаги present/absent, confidence roll-up).
- Web подключается к `@smartfood/shared/analytics`: `AnalyticsProvider` в `main.tsx` (installId в localStorage, sessionId per tab-load), инструментирует `session_started` (once per session), `search_performed` (debounced), `product_opened` (card click), `comparison_viewed` (open drawer), `stale_data_shown` (once per session, когда виден stale-баннер), `store_link_clicked` (source url в детали/сравнении), `api_error` (централизованно на все catalogue fetch).
- Появляется stale-баннер в toolbar каталога, когда хотя бы один visible best offer имеет `freshness === "stale"`, и явный ярлык устаревания в карточке.
- Empty/error/loading/skeleton states остаются, но получают доступное поведение: `role="alert"`, `aria-live="polite"`, кнопка Retry ссылается на onRetry, инпуты и чекбоксы получают явные labels/`aria-*`.
- Ковер тестами: comparison drawer выборка/лимит/очистка, стройка стрилки цен/100 г из общего util, аналитика — session/search/product/stale/store/error, keyboard toggle на card checkbox.

## Capabilities

### New Capabilities

- `web-catalogue-beta`: сценарий «поиск → фильтр → карточка → сравнение (2–3 товара)» на web с явным индикатором свежести и объяснением confidence.
- `web-beta-analytics-instrumentation`: web клиент шлёт словарные события R3 (session/search/product/comparison/stale/store/api_error) в `/v1/events` через shared analytics client, без внешних SDK и без PII.

### Modified Capabilities

Нет: `catalogue-usage-events` (API/схема) и `price-per-unit-normalization` (util) остаются как есть.

## Impact

- `apps/web/src`: новые модули `analytics/`, `comparison/`, дополнения в `catalog/`, `styles.css` (stale banner + comparison drawer + accessibility).
- `packages/shared`: без изменений (уже поставили analytics + comparison util в архивированном change).
- Roadmap stage: **R3**. Closes [#16](https://github.com/Hazyshades/SmartFood/issues/16); part of [#4](https://github.com/Hazyshades/SmartFood/issues/4).

## Non-goals

- Barcode scan и store-locator (R4).
- Персонализация, сохранённые списки, авторизация (R4).
- Мобильный клиент — отдельный change `ship-mobile-catalogue-beta`.
- Дашборды/отчёты usability — отдельный change `usability-beta-plan-and-baseline`.
