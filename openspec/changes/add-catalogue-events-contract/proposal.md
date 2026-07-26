## Why

R3 (#16/#17) требует инструментировать основной путь, а #18 — «согласованные события и понятные названия» для обоих клиентов. Если web и mobile beta начнут строиться до фиксации контракта событий, словарь придётся ретрофитить в две кодовые базы. Аналитика выбрана self-hosted (решение explore-сессии 2026-07-26): без внешних зависимостей, privacy-friendly, стыкуется с R5 observability. Туда же — shared-util цены за единицу: после rescope сравнения на «товар vs товар» (см. #16, spike в комментарии) обе платформы обязаны считать цену/100 г одинаково.

## What Changes

- В `@smartfood/shared` появляется versioned словарь событий beta-воронки (`session_started`, `search_performed`, `product_opened`, `comparison_viewed`, `stale_data_shown`, `store_link_clicked`, `api_error`) с Zod-схемами события и batch-конверта.
- В `apps/api` добавляется `POST /v1/events`: принимает batch, валидирует, пишет в новую таблицу `events` (Prisma, jsonb props), идемпотентен по client-generated `eventId`.
- Появляется offline-запускаемый funnel-отчёт (поиск → карточка → переход в магазин + stale/error срезы) поверх таблицы `events`.
- В `@smartfood/shared` добавляется util нормализации цены за единицу (`priceValue` + `packageText` → цена/100 г, /100 мл или /шт) для compare-экранов web и mobile.

## Capabilities

### New Capabilities

- `catalogue-usage-events`: единый словарь продуктовых событий, приём batch на `/v1/events`, хранение и funnel-отчёт без внешнего analytics-вендора и без PII.
- `price-per-unit-normalization`: детерминированная нормализация цены за единицу из `packageText`, общая для web и mobile.

### Modified Capabilities

Нет: существующие catalogue-эндпоинты и DTO не меняются.

## Impact

- `packages/shared`: схемы событий, словарь имён, price-per-unit util + тесты.
- `apps/api`: events module (controller/service), Prisma-миграция таблицы `events`, unit-тесты.
- `scripts/`: funnel-отчёт.
- Roadmap stage: **R3**. Part of [#18](https://github.com/Hazyshades/SmartFood/issues/18); refs [#16](https://github.com/Hazyshades/SmartFood/issues/16), [#17](https://github.com/Hazyshades/SmartFood/issues/17); контекст rescope — [#33](https://github.com/Hazyshades/SmartFood/issues/33).

## Non-goals

- Подключение `track()` в web/mobile UI — уходит в change'и web/mobile catalogue beta.
- Дашборды (Grafana и т.п.), алерты — R5; для беты достаточно SQL-отчёта.
- Sampling, retention/rotation политики, GDPR-экспорт — объём беты мал, отложено до R5.
- Auth/rate limiting на endpoint (публичная beta без аккаунтов).
- Изменение ingestion/scrapers и существующих catalogue DTO.
