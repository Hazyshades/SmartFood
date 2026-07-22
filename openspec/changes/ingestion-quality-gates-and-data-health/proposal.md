## Why

Узкий срез #13 уже сохраняет историю офферов и отдаёт freshness. Но импорт всё ещё не сигнализирует о плохом покрытии/качестве, частично извлечённые БЖУ могут помечаться как , а команде негде посмотреть сводный data-health по ритейлеру и последним .

## What Changes

- Считать quality report и gate status (//) на каждом успешном/завершённом .
- Ужесточить семантику nutrition confidence: partial macros != ; добавить  при противоречивых значениях.
- Добавить read-only data-health endpoint/отчёт по городу: freshness mix, coverage, последние runs + gate.
- Обновить docs/roadmap под закрытие остатка #13.

## Capabilities

### New Capabilities
- : per-run quality metrics and gate verdict without silent "success".
- : nutrition confidence rules for partial/complete/conflict cases.
- : API report for catalogue trust diagnostics by retailer and recent runs.

### Modified Capabilities

- _(none in main specs yet for these capabilities)_

## Impact

-  schema/, catalog writer, new data-health controller
-  nutrition confidence helpers + tests
-  DTOs for data-health / gate status
- , , 
- Roadmap stage: **R2** / GitHub [#13](https://github.com/Hazyshades/SmartFood/issues/13)

## Non-goals

- Hard-blocking writes or deleting offers on  gate (signal first)
- Full retailer scheduling / anti-bot metrics
- Пятёрочка full catalog (#14)
-  contract + SQL pagination (#15)
