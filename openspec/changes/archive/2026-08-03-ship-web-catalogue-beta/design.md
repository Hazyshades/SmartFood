## Context

Web-приложение — Vite/React SPA (`apps/web`) с уже реализованным списком, фильтрами и product detail (drawer). Аналитика и compare — новая capability, но контракт данных и словарь событий уже зафиксированы в `@smartfood/shared`. R3 добавляет compare + инструментирование, не переписывая существующие модули.

## Decisions

### D1. Comparison в drawer, не отдельная страница

Web SPA не использует роутер (main.tsx решает preview vs main по `location.pathname`). Ввод роутинга ради compare-экрана — избыточный scope. Comparison открывается как overlay-drawer поверх каталога, состояние живёт в `App` (React state), что соответствует шаблону `ProductDrawer`. Роутер добавим, когда появится третий модальный поток.

### D2. Selection ceiling 3, не 4/5

`toggleComparisonSelection` в shared уже фиксирует ceiling 3 (`COMPARISON_MAX_ITEMS`), потому что side-by-side больше 3 колонок не читается на mobile viewport (≤ 900 px). Web использует ту же константу, чтобы не разъезжаться с mobile. Попытка добавить 4-й товар — silent no-op + tooltip «Максимум 3 товара».

### D3. Аналитика в React через provider + hook

`AnalyticsProvider` подключается один раз в `main.tsx`, `useAnalytics()` возвращает `track` для потребителей. `session_started` шлётся из provider при монтировании (once per install ×session — `sessionId` регенерируется каждый tab-load). `stale_data_shown` дедуплицируется на уровне hook через `useRef`-guard, чтобы не флудить события при перерендерах.

### D4. `api_error` через оборачивание API-клиента, не try/catch в компонентах

Компоненты уже используют `api.*` из `../api/index.js`. Добавляется `wrapCatalogueClient({ client, track })`, который перехватывает Promise reject, шлёт `api_error` с endpoint/status и пробрасывает ошибку дальше. Это единственный источник событий об ошибках API — нет двойного счёта.

### D5. installId в localStorage, sessionId — memory

Persist install id между сессиями (`smartfood.install_id` в localStorage), sessionId — просто UUID в модуле, живёт до перезагрузки. Отсутствие localStorage (private mode / SSR-preview) — fallback на in-memory install id, всё продолжает работать без ошибок.

### D6. Stale-баннер за 1 stale-оффер, не «≥ N%»

Пользователю важно знать, что в выдаче есть неактуальные цены, а не проценты. Показываем баннер, если `products.some(p => p.bestOffer?.freshness === "stale")`. Событие `stale_data_shown` шлём once per session при первой такой отрисовке. Ограничение отладим по usability beta (#18).

## Tradeoffs / Risks

- Analytics failing silently → onFailure логирует в `console.warn` и делает 1-минутный cooldown; событие в UI никак не отражается, чтобы не мешать пользователю.
- Overlay-drawer на compare без роутинга — back-кнопка браузера не закрывает drawer. Пока приемлемо (single-page beta), в R4 роутер понадобится для deep-links.
- Debounce поиска — 300 мс. `search_performed` шлётся только после debounce, поэтому воронка не считает промежуточные нажатия.

## Non-goals

- SSR или Next.js миграция.
- Роутер (react-router / TanStack) — отдельная тема R4.
- Sync/persist selection между сессиями (сравнение — временный контекст).
- Кросс-ритейлерное сравнение офферов (см. spike в #16: невозможно без barcode enrichment, R4).

## Windows / scrapers

Не затрагиваются: изменения только в `apps/web` и в браузерном runtime.
