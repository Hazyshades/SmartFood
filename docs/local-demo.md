# Воспроизводимый локальный demo

Этот сценарий проверяет существующий путь SmartFood: seed-данные → API → web
каталог → детализация товара. Он не запускает скрейперы, не требует browser
profile и не удаляет Docker volume.

## Поддерживаемое окружение

- Node.js `22.22.0` и npm `10.9.4` (см. `.nvmrc` и `package.json`);
- Docker Compose с PostgreSQL 17;
- Chromium для browser smoke: `npx playwright install chromium`.

## Быстрый clean-clone сценарий

В PowerShell из корня репозитория:

```powershell
nvm use
npm ci
Copy-Item apps/api/.env.example apps/api/.env
docker compose up -d --wait postgres
npx playwright install chromium
npm run demo:verify
```

`demo:verify` выполняет build, реальные unit-проверки, `prisma migrate deploy`,
seed (reference data + idempotent catalogue ingest), HTTP smoke API и Chromium
smoke собранного web-приложения. Он останавливает временные API/Vite процессы
при успехе, ошибке и прерывании.

Если база уже подготовлена и нужен только следующий полный прогон, достаточно:

```powershell
npm run demo:verify
```

Для поэтапной диагностики доступны:

```powershell
npm run build
npm run test:unit
npm run db:migrate
npm run db:seed
npm run ingest:catalog
npm run demo:prepare
npm run validate:mobile
```

`db:migrate` применяет только уже закоммиченные миграции и подходит для CI.
Создание миграции — отдельная операция разработчика: `npm run db:migrate:dev`.

`db:seed` upsert-ит города/ритейлеров/reference stores/presets и затем вызывает
общий idempotent writer. Повторный импорт каталога без пересоздания reference
data:

```powershell
npm run ingest:catalog
```

Команда читает checked-in fixtures либо `SMARTFOOD_DATA_ROOT`, создаёт
`IngestionRun`, upsert-ит текущие офферы и append-ит raw snapshots. Перед первым
`ingest:catalog` нужен хотя бы один успешный `db:seed`.

> **BREAKING (R2/#14):** default ingest читает `pyaterochka/out`, а не одиночный `pyaterochka/product_result.json`. Если во внешнем data-root был только sample-файл — перенесите/соберите catalog export (`pyaterochka/fetch_catalog.py --sap-code …`) или используйте checked-in fixtures.

## Конфигурация приложений

API читает `apps/api/.env`; web и Expo читают свои локальные файлы:

```powershell
Copy-Item apps/web/.env.example apps/web/.env
Copy-Item apps/mobile/.env.example apps/mobile/.env
```

`VITE_API_URL` указывает на API для web. `EXPO_PUBLIC_API_URL` указывает на API
для Expo: для Android emulator обычно нужен `http://10.0.2.2:3000`, а не
`localhost`.

По умолчанию `SMARTFOOD_DATA_ROOT` не задаётся: R0-контракт использует данные,
закоммиченные в текущем clone. Для внешней выгрузки задайте переменную только на
время команды и передайте директорию с `pyaterochka/out` и `Korotko/out`:

```powershell
$env:SMARTFOOD_DATA_ROOT = 'D:\SmartFood-data'
npm run demo:prepare
# или только повторный импорт:
npm run ingest:catalog
Remove-Item Env:SMARTFOOD_DATA_ROOT
```

Не используйте `SMARTFOOD_DATA_ROOT=.`: workspace-команды запускаются из
подкаталогов и это не является переносимым root.

## Остановка и очистка

Обычная остановка сохраняет локальную БД:

```powershell
docker compose down
```

Полная очистка удаляет volume с данными и выполняется только осознанно:

```powershell
docker compose down --volumes
```

## CI и защита merge

Workflow `.github/workflows/vertical-slice.yml` публикует job
`vertical-slice` на pull request и push. После первого успешного запуска
администратор репозитория должен добавить этот status check в GitHub ruleset
или branch protection как required; наличие YAML-файла само по себе не блокирует
merge.


## Data health

После `demo:prepare` / `ingest:catalog` можно проверить сводку доверия к данным:

```powershell
Invoke-RestMethod http://localhost:3000 (API routes under `/v1`)/data-health?cityId=moscow | ConvertTo-Json -Depth 6
```

Ответ включает freshness mix, coverage состава/БЖУ по ритейлеру и последние `IngestionRun` с `qualityGateStatus`.

## Product events и funnel-отчёт

`POST /v1/events` принимает batch продуктовых событий от web/mobile beta
(словарь имён и схемы — в `@smartfood/shared`). Отчёт по воронке
«поиск → карточка → переход в магазин» и счётчикам stale/error строится
локально по таблице `events`:

```powershell
npm run report:events
# другой период (по умолчанию 7 дней) — аргумент пробрасывается только через workspace-форму:
npm --workspace @smartfood/api run events:report -- --days=14
```

Требуется поднятая БД и применённые миграции (`npm run db:migrate`).

### CSV и per-client output

CSV-режим выводит по одной строке для каждого шага воронки и каждого среза
`all`, `web`, `mobile`; колонки: `client,step,events,uniqueInstalls,medianSecondsToDetail`.

```powershell
npm run report:events -- --days=7 --format=csv
# явная workspace-форма для другого периода:
npm --workspace @smartfood/api run events:report -- --days=14 --format=csv
```

### Synthetic events для проверки отчёта

`npm run synth:events` строит детерминированную выгрузку событий (одинаковый
seed → одинаковые числа) и умеет работать без БД. Все install id имеют
префикс `synthetic-`, поэтому их легко отделить от реальной беты и удалить
перед стартом настоящего week 1.

Быстрая проверка формата без БД (JSON или CSV, на stdout):

```powershell
npm run synth:events -- --dry-run --format=csv --installs=30
npm run synth:events -- --dry-run --format=json --installs=30
```

Загрузить синтетику в поднятую БД, посмотреть реальный отчёт и вычистить её
до реальных сессий:

```powershell
npm run synth:events -- --purge --installs=30
# … посмотреть npm run report:events как обычно …
npm run synth:events -- --purge --skip-insert --no-report
```

`--seed=<n>` меняет распределение (по умолчанию 42), `--days=<n>` — окно
(по умолчанию 7), `--installs=<n>` — количество синтетических install id
(по умолчанию 20). Baseline в `docs/product-analytics.md` заполняется только
по реальным событиям week 1, а не по этому фикстуру.
