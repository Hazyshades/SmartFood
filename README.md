# SmartFood

SmartFood - агрегатор продуктов питания с анализом состава.

## Структура

```
apps/                          # Основные приложения
  api/                         #   NestJS API (порт 3000)
  web/                         #   Vite + React SPA (порт 5173)
  mobile/                      #   Expo React Native (мобилка)
packages/                      # Общие пакеты
  shared/                      #   DTO, схемы Zod, константы, пресеты
  ingest/                      #   Адаптеры магазинов + нормализация
Korotko/ pyaterochka/ kuper/   # Python-скрейперы и исторические данные
docker-compose.yml             # PostgreSQL 17
```

## Скрипты (package.json)

**Основные (для ежедневной разработки):**
- `dev:api` — API сервер
- `dev:web` — сайт
- `dev:mobile` — мобильное приложение
- `db:generate` — генерация Prisma Client
- `db:migrate` — миграция БД
- `db:seed` — заливка данных (из JSON скрейперов в PostgreSQL)

**Дополнительные:**
- `build` — сборка всех пакетов (shared → ingest → api → mobile → web)
- `test` — прогон всех тестов
- `ingest:korotko` — инспекция данных из Korotko-скрейпера
- `test:foundation` — офлайн-проверка Python и ingest-контракта

## Корень данных и офлайн-проверка

По умолчанию ingest использует корень репозитория как `dataRoot` и читает
`pyaterochka/product_result.json` и `Korotko/out`. Поэтому после обычного
клонирования дополнительная настройка пути не нужна.

Если fixtures расположены вне репозитория, задайте `SMARTFOOD_DATA_ROOT` как
каталог, внутри которого находятся папки `pyaterochka/` и `Korotko/`:

```powershell
$env:SMARTFOOD_DATA_ROOT = "D:\data\smartfood"
npm run ingest:korotko
```

Для проверки основы ingestion без браузера, сети или базы данных запустите:

```powershell
npm run test:foundation
```

Команда последовательно запускает существующие Python unit-тесты Korotko,
собирает workspace-зависимость `@smartfood/shared` и запускает Vitest-тесты
пакета `@smartfood/ingest`.

## Browser profiles

Browser profiles, cookies и локальные logs не хранятся в Git.
История очищена; локальный bootstrap: [docs/browser-profiles.md](docs/browser-profiles.md).

## OpenSpec

Крупные изменения ведутся через локальный `openspec/` root.
Product baseline и очередь changes: [docs/roadmap.md](docs/roadmap.md).
Краткий workflow (proposal/design/specs/tasks и связь с GitHub Issues):
[docs/openspec.md](docs/openspec.md).

## Выгрузка Kuper

Поддерживается один контур: `Korotko/out` → ingest. Историческая папка
`kuper/data` не используется приложением и не подходит как источник состава
или КБЖУ.

Полная инструкция, формат и правила качества: [docs/kuper-export-agent-guide.md](docs/kuper-export-agent-guide.md).

Быстрая проверка Python-кода:

```powershell
python -m unittest discover -s Korotko/tests -v
python -m Korotko.build_catalog
python -m Korotko.validate_export
```

## Что выгружается (модель данных)

По каждому продукту:
- **Карточка**: название, бренд, фото, цена по магазинам
- **Нутриенты**: белки/жиры/углеводы/ккал на 100г + уровень доверия
- **Флаги**: пальмовое масло, сахар, подсластители, глютен + причина
- **Остальное**: состав (текст), штрихкод, ссылки на источник

Флаги выводятся только при уровне `confirmed` или `likely`.

## Как работает

**Сайт (web):** React SPA в одном файле. Слева — сайдбар с фильтрами (город, магазины, пресеты, слайдер белка, поиск). Справа — сетка карточек. По клику — детальное модальное окно. Есть режим превью телефона (`/preview/mobile`).

**Мобилка (mobile):** Expo React Native. Хедер с кнопкой баркода, поиск, чипсы фильтров, список карточек, нижний sheet с деталями продукта. Те же флаги, нутриенты, цены.

**API:** NestJS + Prisma. Эндпоинты: `/cities`, `/retailers`, `/filters`, `/products` (с пагинацией/сортировкой/фильтрацией), `/products/:id`, `/products/by-barcode/:barcode`.

**Данные:** Python-скрейперы (Playwright) выгружают JSON → `packages/ingest` читает, нормализует, дерайвит флаги → Prisma seed заливает в PostgreSQL → API отдаёт фронтам.
