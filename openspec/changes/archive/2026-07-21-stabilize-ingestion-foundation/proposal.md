## Why

После реорганизации скрейперы и ingestion ещё зависят от неявного текущего каталога и устаревшей машинной конфигурации. В частности, пример окружения задаёт абсолютный data root, а результат Пятёрочки по умолчанию сохраняется не по пути fixture, который читает ingest. Это делает новый clone и проверку сквозного потока данных ненадёжными.

## What Changes

- Установить единый переносимый контракт путей для scraper outputs и fixtures с явным `SMARTFOOD_DATA_ROOT` и детерминированными repo-relative значениями по умолчанию.
- Привести CLI-значения по умолчанию скрейпера Пятёрочки к контракту `pyaterochka/product_result.json`, используемому ingest, seed и adapter tests.
- Сделать расположение локального browser profile явным и безопасным для локального запуска, не включая очистку или переписывание старой Git-истории.
- Устранить зависимости Python entrypoints от регистра файловой системы и от произвольного рабочего каталога.
- Добавить быстрые проверки, подтверждающие, что скрейперы, fixture, ingest и seed используют согласованный контракт без запуска сетевого scraping.
- Обновить краткую документацию запуска, включая один актуальный способ задать data root.

## Capabilities

### New Capabilities

- `portable-scraper-runtime`: Скрипты Пятёрочки и Korotko разрешают data/output/profile paths одинаково на Windows и case-sensitive ОС, независимо от текущей директории.
- `ingestion-fixture-contract`: Producer fixture, TypeScript ingest, Prisma seed и их тесты используют единый проверяемый путь и формат входных данных.
- `scraper-foundation-validation`: Репозиторий предоставляет быстрые офлайн-проверки импортов и path/fixture contract перед запуском скрейпера или seed.

### Modified Capabilities

- Нет существующих OpenSpec capabilities: baseline создаётся этим change.

## Impact

- `pyaterochka/` и `Korotko/` Python entrypoints и их tests.
- `.env.example`, README и документация запуска.
- `packages/ingest/` и `apps/api/prisma/seed.ts`, если для контракта потребуется централизованное разрешение пути.
- GitHub roadmap: реализует функциональную часть R0/#8 и создаёт OpenSpec baseline из #9; очистка исторических browser profiles находится вне scope по решению владельца.

## Tracking

- GitHub Issue: [#9 R0 · Инициализировать OpenSpec и зафиксировать product baseline](https://github.com/Hazyshades/SmartFood/issues/9)
- Related functional issue: [#8](https://github.com/Hazyshades/SmartFood/issues/8)
- Parent epic: [#1](https://github.com/Hazyshades/SmartFood/issues/1)
- Archive path: `openspec/changes/archive/2026-07-21-stabilize-ingestion-foundation/`
