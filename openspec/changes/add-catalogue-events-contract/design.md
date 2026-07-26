## Context

#18 требует privacy-conscious аналитику воронки для web и mobile beta. Внешние SDK (PostHog, Plausible) дают готовые дашборды, но тянут вендора, сетевую зависимость и вопросы приватности. Выбран собственный минимальный pipeline на существующем стеке NestJS + Prisma + PostgreSQL.

## Decisions

### D1. Self-hosted `/v1/events` вместо стороннего SDK

- Плюс: нет внешнего вендора и ключей; данные остаются в нашей БД; словарь событий версионируется в `@smartfood/shared` рядом с DTO — клиенты физически не могут разъехаться в именах.
- Минус: нет готовых дашбордов. Митигация: funnel-отчёт — SQL через Prisma, запускается скриптом; в R5 та же таблица подключается к observability-стеку.

### D2. Идемпотентность по client-generated `eventId`

Клиенты буферизуют события и шлют batch'ами (flush по количеству/таймеру/переходу в background), значит доставка at-least-once. `eventId` (UUID v4, генерирует клиент) + unique index в БД превращают повторную доставку в no-op. Endpoint отвечает `202` с счётчиками `accepted/duplicates/rejected`; невалидные события отбрасываются поштучно, не роняя batch.

### D3. Анонимность на уровне схемы

В конверте нет полей для PII: только `installId` (UUID, генерируется при первом запуске клиента), опциональный `sessionId`, `client` (`web` | `mobile`), `appVersion`. IP не сохраняется. Схема события — `name` из закрытого enum + `props` (плоский объект, ограничение размера). Закрытый enum имён — сознательно: добавление события = PR в shared, это и есть «согласованные события» из #18.

### D4. Словарь событий v1

`session_started`, `search_performed` (q-длина, фильтры — без текста запроса), `product_opened` (productId, источник: list/compare/deeplink), `comparison_viewed` (кол-во товаров), `stale_data_shown` (экран), `store_link_clicked` (retailerCode), `api_error` (endpoint, status). Покрывает funnel «поиск → карточка → переход в магазин» из roadmap R3 и activation/freshness-срезы из #18.

### D5. Price-per-unit util в shared, не в API

`ProductCardDto.packageText` уже отдаётся клиентам; парсинг `«180 г» → { amount, unit }` и приведение к цене/100 г (/100 мл, /шт) — чистая функция без I/O. Размещение в `@smartfood/shared` гарантирует идентичный расчёт на web и mobile (критерий паритета эпика #4). Непарсибельный `packageText` → `null`, UI обязан показывать «—», а не 0.

## Tradeoffs / Risks

- Закрытый enum имён событий трётся о скорость экспериментов — принято: в бете дисциплина словаря важнее гибкости.
- Таблица `events` растёт без retention — приемлемо для объёма беты; retention-политика явно отложена в R5 (non-goal).
- Batch без auth может ловить мусор — ограничения: max 50 событий/batch, props ≤ 2 КБ, строгая Zod-валидация; полноценный rate limiting — R5.

## Non-goals

См. proposal; дополнительно: никакой автоматической отправки ошибок JS-runtime (только явные `api_error` из API-клиента).

## Windows / scrapers

Скраперы не затрагиваются; переносимость путей не задета (нет файлового I/O вне стандартного стека).
