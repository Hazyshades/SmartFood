## Why

R3 (#18) требует, чтобы бета была измеримой: команда знает, проходят ли пользователи ключевой сценарий и где ломается. Инструментирование клиентов и endpoint `POST /v1/events` уже готовы (`add-catalogue-events-contract`, `ship-web-catalogue-beta`, `ship-mobile-catalogue-beta`). Осталось: (1) отчёт по воронке видит client-разрез и время до ключевых шагов, (2) существует документ с планом usability-сессий и способом сбора feedback, (3) зафиксирован baseline и список приоритетных UX-улучшений.

## What Changes

- Расширение скрипта `apps/api/prisma/events-report.ts` (алиас `npm run report:events`): funnel и health-разрезы дополнительно ломаются по `client` (`web` | `mobile`), измеряется медианное время от `search_performed` до `product_opened` в рамках одного install/session, добавляется CSV-вывод (`--format=csv`).
- Новый документ `docs/usability-beta.md`: цели беты, критерии отбора участников (5–8 человек), сценарий сессии (задачи для web и mobile), протокол наблюдения, канал сбора feedback (форма), правила обработки данных.
- Новый документ `docs/product-analytics.md`: список событий, как они соотносятся с воронкой, определения baseline-метрик (activation, search→detail, comparison_viewed_per_session, stale_rate, api_error_rate).
- Обновлён `docs/local-demo.md`: команды для формата CSV и per-client разрезов.

## Capabilities

### Modified Capabilities

- `catalogue-usage-events`: у отчёта появляются требования разрезать funnel/health по клиенту, считать time-to-detail и уметь CSV-выгрузку — без изменения формата API/схемы событий.

### New Capabilities

- `usability-beta-programme`: документированный протокол ограниченной бета-программы (участники, задачи, feedback, baseline) с явными критериями «отчёт готов».

## Impact

- `apps/api/prisma/events-report.ts` + новые unit-тесты для агрегатов.
- Новые документы в `docs/`.
- Roadmap R3 note обновляется.
- Roadmap stage: **R3**. Closes [#18](https://github.com/Hazyshades/SmartFood/issues/18); part of [#4](https://github.com/Hazyshades/SmartFood/issues/4).

## Non-goals

- Внешние дашборды (Grafana / Metabase) — R5.
- GDPR-экспорт и retention — R5.
- Push-нотификации о падениях funnel — R5.
- Проведение самой бета-сессии с пользователями (документ фиксирует план, запуск — операционная работа).
