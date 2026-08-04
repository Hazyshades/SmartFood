# SmartFood — дорожная карта развития

> Живой, outcome-driven план. Зафиксирован 20 июля 2026 года в ходе исследования
> кодовой базы, после merge-коммита `3067d64`. Это не календарное обещание:
> переход между этапами происходит только после выполнения критериев готовности.

## 1. Продуктовая цель

SmartFood помогает выбрать продукт в конкретном магазине и городе по цене,
наличию, составу и пищевой ценности. Рекомендация должна быть объяснимой:
пользователь видит источник, свежесть данных, найденные ингредиенты и уровень
доверия, а не получает непрозрачный «здоровый / нездоровый» вердикт.

```text
Источники магазинов
        │
        ▼
Сбор → raw JSON → нормализация и контроль качества
        │                         │
        ▼                         ▼
 PostgreSQL ← история цен, состава и свежести данных
        │
        ▼
  единый API и доменные контракты
        │
   ┌────┴─────┐
   ▼          ▼
 Web       Mobile
исследовать  быстро выбрать товар в магазине
сравнивать   сканировать и сверять
```

### Роли клиентов

| Клиент | Главная роль | Не должен дублировать на первом этапе |
| --- | --- | --- |
| Web | Исследование каталога, сравнение магазинов и детальное объяснение выбора | Нативную камеру и офлайн-синхронизацию |
| Mobile | Быстрый поиск в магазине, сохранённые предпочтения, затем сканирование штрихкода | Полную замену сложного web-исследования |

### Осознанные границы MVP

- Первая beta ориентирована на покупателя, который хочет избегать нежелательных
  ингредиентов и понимать состав. Это лучше соответствует уже реализованным
  флагам, чем медицинские рекомендации или обещание экономии при одном источнике.
- Это сервис информированного выбора, а не медицинская диагностика или
  гарантия отсутствия аллергенов.
- Жёсткие фильтры допускают только данные с уровнем `confirmed` или `likely`.
- Авторизация, OCR и Честный ЗНАК/Data Matrix не блокируют первую ценность
  каталога. Штрихкод входит позже, когда локальные данные уже надёжны.
- Общими должны быть доменные контракты, API-клиент и design tokens; не нужно
  преждевременно строить единый визуальный UI-kit для CSS и React Native.

## 2. Зафиксированная стартовая точка

Проект уже содержит вертикальный срез: Python-скрейперы, TypeScript ingest,
Prisma/PostgreSQL, NestJS API, Vite web и Expo mobile. Сейчас это **этап
интеграции и hardening перед внутренним MVP-демо**, а не готовый публичный
релиз.

| Область | Состояние на старте | Следствие для плана |
| --- | --- | --- |
| Git | Browser profiles/logs удалены из рабочего дерева и из истории (`git filter-repo`, #7) | Держать profiles вне репо; bootstrap — в docs/browser-profiles.md |
| Данные | Большая выгрузка Korotko/METRO, компактный catalog export Пятёрочки (`pyaterochka/out`); прочие ритейлеры — заглушки | Не обещать кросс-магазинное сравнение до расширения источников |
| Качество | Состав покрыт заметно лучше БЖУ; данные о цене/наличии устарели | Нужны freshness, дедупликация и правила confidence |
| Клиенты | Web и mobile уже используют единый API для каталога, фильтров и деталей | Рефакторить до роста экранов, а не переписывать всё сразу |
| Операции | OpenSpec root есть; нет подтверждённого чистого CI/e2e запуска | Сначала сделать pipeline воспроизводимым (R1), затем масштабировать фичи |

### Непосредственно известные блокеры

1. ~~Устаревший путь `5ka_product_result.json`~~ — закрыто в #8 / #24:
   канонический consumer path — `pyaterochka/out` (#14); `product_result.json` остаётся single-PLU utility.
2. ~~`.env.example` с абсолютным путём старой машины~~ — закрыто в #8 / #24:
   используется `SMARTFOOD_DATA_ROOT` или корень репозитория.
3. ~~Browser profiles в merge~~ — закрыто в #7 (ignore + history purge).
4. ~~Seed пересоздаёт snapshots и offers~~ — закрыто в #12/#13 (idempotent upsert, `OfferObservation`, freshness, quality gates, data-health).
5. ~~Сломанные scraper imports после реорганизации~~ — закрыто в #8 / #24:
   `npm run test:foundation` и entrypoint smoke проходят из внешнего CWD.

## 3. Последовательность вех

```text
R0  Landing zone
 │  merge + безопасность репозитория + единые пути
 ▼
R1  Reproducible vertical slice
 │  build → migrate → seed → API → web/mobile smoke
 ▼
R2  Trusted data foundation
 │  дедупликация, история, freshness, качество и 2 реальных источника
 ▼
R3  Usable catalogue beta
 │  web: исследование и сравнение; mobile: быстрый выбор
 ▼
R4  In-store loop
 │  штрихкод, fallback, предпочтения и сохранённые товары
 ▼
R5  Public-beta operations
    деплой, наблюдаемость, безопасность, новые города и магазины
```

## R0 — Landing zone: стабилизировать post-merge базу

**Цель:** получить чистую и понятную базовую ветку, из которой можно безопасно
делать изменения.

### Работа

- Провести аудит завершённого merge: принять решение по browser profiles,
  локальным логам и прочим производным данным, не оставляя их в Git по
  умолчанию.
- Зафиксировать правила `.gitignore` и способ подготовки локальных профилей
  скрейпера без их публикации.
- Выровнять пути данных, переменные окружения и импорты после реорганизации
  каталогов; все пути должны быть относительными к репозиторию или явной
  переменной окружения.
- Инициализировать OpenSpec теперь, когда merge уже зафиксирован отдельным
  коммитом; bootstrap процесса не должен смешиваться с прикладными изменениями.
- Зафиксировать data contract: источник, внешний id, город, reference store,
  timestamp, цена, наличие, состав, БЖУ и уровень confidence.

### Критерии готовности

- Базовая ветка не содержит неотслеживаемых секретов, browser state или
  machine-specific generated data.
- Чистый clone содержит только необходимые исходники и тестовые данные.
- Все data paths работают одинаково на Windows и case-sensitive ОС.
- Для следующей работы есть OpenSpec root и отдельные изменения не смешиваются
  с инфраструктурной уборкой.

## R1 — Reproducible vertical slice и ранний рефакторинг

**Цель:** любой разработчик может поднять демо без ручного знания внутренней
структуры репозитория.

### Работа

- Довести до автоматической проверки цепочку:
  `install → build → migrate → seed → API smoke → web smoke`.
- Добавить CI для typecheck/build, unit tests, миграции и минимального seed/API
  smoke. Web и mobile не должны маскировать отсутствие тестов командами `echo`.
- Завести безопасные `.env.example` и локальные настройки для API, web и Expo.
- Выполнить минимальный enabling-refactor больших клиентских файлов по
  feature-границам: `catalog`, `filters`, `product-detail`, `api`, `shared-ui`.
  Не менять визуальный UX одновременно с разбиением кода.
- Вынести локальные states loading/error и доменные форматтеры из экранов;
  общий typed API-client и versioned contract закрепить в R2, когда стабилен
  import и фактическая схема данных.
- Оставить UI раздельным для web и React Native, но вынести shared contracts и
  tokens в пакеты; не строить кроссплатформенную библиотеку компонентов до
  подтверждённой потребности.

### Критерии готовности

- Сборка и тесты проходят в CI на чистом окружении.
- Seed загружает данные без ручной правки путей.
- API отдаёт каталог, фильтры, детализацию и barcode lookup в smoke-сценарии.
- Web и mobile показывают одну и ту же карточку товара через общий контракт.
- Модули клиентов можно менять независимо, не редактируя монолитные `App.tsx`
  и `main.tsx` целиком.

## R2 — Trusted data foundation

**Цель:** сделать данные главным конкурентным преимуществом, а не статической
демонстрацией интерфейса.

### Работа

- Сделать ingest идемпотентным: дедупликация по ритейлеру и external id,
  upsert текущего оффера и сохранение истории наблюдений вместо глобального
  удаления snapshots/offers.
- Ввести quality gates для каждого запуска: число товаров, дубликаты, доля
  состава, доля БЖУ, процент ошибок, свежесть, покрытие категорий.
- Сформулировать SLO свежести до показа цены и наличия пользователю. До
  выполнения SLO отображать timestamp и не подавать данные как актуальные.
- Разделить `confirmed`, `likely`, `unknown` и `conflict`: частично извлечённые
  БЖУ не должны автоматически считаться полностью подтверждёнными.
- Закрыть ошибки выгрузки категорий и добавить расписание обновления с
  checkpoint/resume, прозрачными ошибками anti-bot и метриками.
- Подключить полноценный каталог Пятёрочки как второй реальный источник;
  заглушки Магнита, ВкусВилла и Дикси не выдавать за поддерживаемые данные.
- Ввести versioned API contract и отдельный platform-neutral API-client с
  runtime-схемами, чтобы web и mobile не дублировали `fetch`, query serialization
  и проверку DTO.
- Перенести сортировку и пагинацию каталога из памяти в PostgreSQL, добавить
  индексированный полнотекстовый поиск и нагрузочный тест каталога.

### Критерии готовности

- Повторный import не создаёт дубликатов и не стирает историю цен.
- В API есть происхождение и время каждого оффера.
- Есть как минимум два работающих ритейлера в одном городе и понятный статус
  данных каждого из них.
- Web и mobile используют один проверяемый API-client и одну интерпретацию
  доменных ответов.
- Строгие health-фильтры воспроизводимо исключают неизвестные данные.
- Команда видит метрики свежести, ошибок и покрытия до публикации выгрузки.

## R3 — Usable catalogue beta для web и mobile

**Цель:** проверить основную пользовательскую ценность до сложной персонализации.

### Web: исследование и сравнение

- Быстрый поиск, фильтры и пресеты с объяснением, почему товар прошёл или не
  прошёл фильтр.
- Сравнение офферов нескольких магазинов, timestamp цены и ссылка на источник.
- Удобная детализация состава, БЖУ, confidence и причины флагов.
- Responsive и keyboard-accessible интерфейс, понятные empty/error/loading
  состояния, аналитика воронки «поиск → карточка → переход в магазин».

### Mobile: быстрый выбор в магазине

- Компактный каталог, поиск, фильтры, карточка товара и понятный индикатор
  свежести данных.
- Быстрый повтор последнего поиска и кэш последнего успешного результата;
  это не полноценный offline-first режим.
- Проверка на реальных устройствах: медленная сеть, маленький экран, deep link
  в карточку и корректный `EXPO_PUBLIC_API_URL`.

### Критерии готовности

- Пользователь за короткий сценарий находит товар, понимает цену, состав и
  степень уверенности данных на обеих платформах.
- Web и mobile не расходятся в интерпретации фильтров и product detail.
- Есть usability-сессии с целевой аудиторией и приоритизированные выводы.

## R4 — In-store loop: штрихкод и личный контекст

**Цель:** перевести продукт из каталога в помощника прямо у полки магазина.

### Работа

- Реальный barcode scan в Expo: permission flow, камера, debounce, ручной ввод
  и корректное состояние «товар не найден».
- Единый маршрут: локальный `/products/by-barcode` → безопасный fallback в
  Open Food Facts → явное различение источников и их confidence.
- Сохранённые товары, список покупок и предпочтения пользователя. До появления
  синхронизации можно начать с локального хранения; авторизацию добавлять лишь
  когда она нужна для переноса данных между устройствами.
- Не давать медицинских обещаний; для аллергий и диет всегда показывать
  исходный состав и предупреждение о неполноте данных.

### Критерии готовности

- Сканирование надёжно обрабатывает успешный результат, отсутствие товара и
  недоступную сеть.
- Пользователь понимает, откуда взялись сведения и что именно неизвестно.
- Личные данные имеют минимальную модель хранения, политику удаления и ясный
  путь миграции к аккаунту.

## R5 — Public beta и эксплуатация

**Цель:** выпускать ценность регулярно, не теряя контроль над качеством данных
и пользовательским доверием.

### Работа

- Разделить dev/staging/production, развернуть API, БД, web и mobile release
  pipeline; управлять секретами вне Git.
- Логи, алерты и dashboard для ingest, API latency/error rate, freshness и
  качества данных.
- Политика хранения raw snapshots и история цен, резервное копирование,
  миграции БД и rollback-процедуры.
- Privacy policy, правила использования источников и юридическая проверка
  автоматизированного сбора данных перед публичным масштабированием.
- Расширение по одному измерению за раз: сначала новый ритейлер в Москве, затем
  новый город с отдельными reference stores и метриками качества.

### Критерии готовности

- Публичная beta имеет повторяемое развёртывание, наблюдаемость и понятный
  процесс реакции на устаревшие/ошибочные данные.
- Новые источники и города подключаются по описанному adapter/data-contract
  процессу, а не через разовые скрипты.

## 4. Сквозной рефакторинг: что делать рано, а что отложить

| Когда | Рефакторинг | Зачем |
| --- | --- | --- |
| R0 | Чистка Git, переносимые пути, отделение runtime state от исходников | Без этого CI, безопасность и merge будут хрупкими |
| R1 | Feature-модули web/mobile, API client, query builder, shared contracts/tokens | Ускоряет дальнейшие UI-изменения без дублирования логики |
| R2 | Идемпотентный ingest, repository/service границы, DB pagination/search | Делает каталог масштабируемым и данные достоверными |
| R3 | Design tokens, accessibility primitives, сценарии ошибок и аналитики | Сохраняет согласованность двух клиентов |
| R4 | Граница local profile / account / sync, capability-based camera service | Не позволяет barcode/auth расползтись по UI |
| R5 | Конфигурация окружений, observability, release automation | Нужны для публичной эксплуатации, а не для первого прототипа |

Не делать преждевременно: микросервисы, универсальный кроссплатформенный UI-kit,
сложные рекомендации на ML, OCR, полный offline-first и авторизацию «на всякий
случай».

## 5. Метрики, по которым принимаются решения

### Данные

- количество уникальных товаров и офферов без дублей;
- доля товаров с составом, частичными/полными БЖУ и достоверным barcode;
- свежесть цены/наличия по источнику;
- успешность выгрузок и доля незавершённых категорий;
- доля `confirmed`/`likely`/`unknown`/`conflict`.

### Продукт

- время от поиска или сканирования до понятного ответа;
- конверсия «поиск → карточка → переход к офферу»;
- процент пустых результатов и причины;
- использование пресетов/фильтров и их последующая корректировка;
- возврат к сохранённым товарам и спискам после появления R4.

### Надёжность

- успешность CI, миграций и seed-smoke;
- API error rate и latency;
- доля релизов с rollback;
- число утечек/случайно закоммиченных профилей, секретов или generated data —
  целевое значение всегда ноль.

## 6. Очередь будущих OpenSpec changes

После R0 крупные работы фиксируются отдельными, проверяемыми changes.
Краткий процесс: [openspec.md](./openspec.md).

Очередь:

1. ~~`stabilize-ingestion-foundation`~~ — заархивирован (R0/#8, #9, PR #24)
2. ~~`make-local-demo-reproducible`~~ — заархивирован (R1/#10)
3. ~~`preserve-offer-history-and-deduplicate-imports`~~ — дедуп закрыт в
   `idempotent-production-ingestion` (#12); история+freshness — в
   `preserve-offer-history-and-freshness` (#13 partial)
4. ~~`add-pyaterochka-catalog-ingestion`~~ (#14)
5. ~~Остаток `#13`: quality gates + honest confidence (+ data-health)~~ — `ingestion-quality-gates-and-data-health`
6. ~~Versioned `/v1` + SQL pagination/search (#15)~~ — `version-catalogue-api-sql-search`
7. ~~Analytics-контракт и price-per-unit (#18 pre-req)~~ — `add-catalogue-events-contract`
8. ~~Web catalogue beta (#16)~~ — `ship-web-catalogue-beta`
9. ~~Mobile catalogue beta (#17)~~ — `ship-mobile-catalogue-beta`
10. ~~Usability beta plan + funnel report по клиенту (#18)~~ — `usability-beta-plan-and-baseline`
11. ~~`enrich-catalogue-barcodes` (R4/#33)~~ — barcode confidence, matcher, data-health coverage
12. ~~`introduce-barcode-lookup` (R4/#19)~~ — source-aware `/products/by-barcode` + Expo scanner
13. ~~`mobile-local-preferences-and-lists` (R4/#20)~~ — LocalStore + saved/list/preferences + persistent installId
14. `prepare-public-beta-operations` (R5)

Каждый change должен содержать outcome, границы, data/API/UI impact,
миграции, тесты, rollout/rollback и измеримый критерий готовности. Не нужно
создавать один гигантский change на всю дорожную карту.

## 6a. GitHub-трекер дорожной карты

Каждый этап закреплён milestone, эпиком и набором проверяемых задач в GitHub.
Эпик — точка обзора прогресса; дочерние Issues содержат scope, критерии
готовности и зависимости.

| Этап | Milestone и эпик | Дочерние задачи |
| --- | --- | --- |
| R0 | [#1 — Стабилизировать post-merge базу](https://github.com/Hazyshades/SmartFood/issues/1) | [#7](https://github.com/Hazyshades/SmartFood/issues/7)–[#9](https://github.com/Hazyshades/SmartFood/issues/9) |
| R1 | [#2 — Воспроизводимый вертикальный срез](https://github.com/Hazyshades/SmartFood/issues/2) | [#10](https://github.com/Hazyshades/SmartFood/issues/10)–[#11](https://github.com/Hazyshades/SmartFood/issues/11) |
| R2 | [#3 — Доверенный фундамент данных](https://github.com/Hazyshades/SmartFood/issues/3) | [#12](https://github.com/Hazyshades/SmartFood/issues/12)–[#15](https://github.com/Hazyshades/SmartFood/issues/15) |
| R3 | [#4 — Catalogue beta](https://github.com/Hazyshades/SmartFood/issues/4) | [#16](https://github.com/Hazyshades/SmartFood/issues/16)–[#18](https://github.com/Hazyshades/SmartFood/issues/18) |
| R4 | [#5 — In-store loop](https://github.com/Hazyshades/SmartFood/issues/5) | [#19](https://github.com/Hazyshades/SmartFood/issues/19)–[#20](https://github.com/Hazyshades/SmartFood/issues/20) |
| R5 | [#6 — Public beta и эксплуатация](https://github.com/Hazyshades/SmartFood/issues/6) | [#21](https://github.com/Hazyshades/SmartFood/issues/21)–[#23](https://github.com/Hazyshades/SmartFood/issues/23) |

## 7. Решения, которые предстоит подтвердить

1. Целевая первая аудитория: покупатель, выбирающий «здоровее», пользователь с
   конкретной диетой или ценочувствительный покупатель. Это определит порядок
   фильтров, данных и метрик.
2. Допустимая свежесть цены/наличия и условия скрытия устаревших данных.
3. Правовой и технический способ регулярного получения данных у каждого
   ритейлера.
4. Нужно ли web и mobile выпускать одновременно на public beta или mobile
   сначала остаётся внутренним in-store экспериментом.
5. Когда личные данные оправдают аккаунт и синхронизацию между устройствами.

## Ближайший следующий шаг

R0, R1, R2 и R3 закрыты. В R3 влиты:
- [#16](https://github.com/Hazyshades/SmartFood/issues/16) `ship-web-catalogue-beta`:
  compare 2–3 товаров (`buildComparisonRow` в `@smartfood/shared`), stale-баннер,
  доступные loading/empty/error, ARIA + focus-outline, аналитика словарных событий
  (`session_started`, `search_performed`, `product_opened`, `comparison_viewed`,
  `stale_data_shown`, `store_link_clicked`, `api_error`).
- [#17](https://github.com/Hazyshades/SmartFood/issues/17) `ship-mobile-catalogue-beta`:
  compare-экран на shared util, touch-targets ≥ 44×44, freshness-pill,
  navigation-reducer с `compare`, аналитика по тому же контракту, ephemeral
  installId с чек-листом на persistent-storage в R4.
- [#18](https://github.com/Hazyshades/SmartFood/issues/18) `usability-beta-plan-and-baseline`:
  `events-report` даёт разрез по клиенту, median time-to-detail и CSV;
  `docs/product-analytics.md` + `docs/usability-beta.md` фиксируют baseline
  (`TBD (fill after week 1)`), сценарии сессий, канал feedback.

Bootstrap профилей: [browser-profiles.md](./browser-profiles.md). Data root:
`SMARTFOOD_DATA_ROOT` или корень репозитория (`pyaterochka/out`, `Korotko/out`).

Аналитика и compare полностью проходят через `@smartfood/shared` (`analytics/`,
`comparison/`, `pricing/`) — web и mobile НЕ дублируют формулы. Функциональные
гейты: `npm run test:unit` (packages/shared, api, mobile, web) — зелёные;
`openspec validate --strict` — зелёные для всех активных changes.

R0..R4 закрыты. В R4 влиты:
- [#33](https://github.com/Hazyshades/SmartFood/issues/33) `enrich-catalogue-barcodes`: pure `matchBarcodeCandidates` + `FixtureOffSearcher`/`LiveOffSearcher`, CLI `npm run --workspace @smartfood/api prisma:enrich-barcodes -- --dry-run --source fixture`, confidence-модель `retailer` (confirmed) / `openfoodfacts` (likely) / `conflict`, миграция `20260804120000_barcode_confidence`, покрытие в `/v1/data-health` (`barcodeCoverage`, `confirmedBarcodeCoverage`).
- [#19](https://github.com/Hazyshades/SmartFood/issues/19) `introduce-barcode-lookup`: `/v1/products/by-barcode/:barcode` возвращает `BarcodeLookupDto` (`match`, `confidence`, `freshness`, `product | externalProduct | reason`), fallback в Open Food Facts (capped `likely`), `normalizeBarcode` в `@smartfood/shared`, mobile-скрин `BarcodeScannerScreen` c `expo-camera`, manual-ввод, debounce, `BarcodeResultScreen` с явной провенансной пометкой.
- [#20](https://github.com/Hazyshades/SmartFood/issues/20) `mobile-local-preferences-and-lists`: `LocalStore` (AsyncStorage + in-memory), persistent installId, `SavedProduct`/`ShoppingListItem`/`Preferences` с zod-схемами, bottom-tab bar `Каталог / Сохранённые / Список / Настройки`, preferences seed стартовые фильтры, аналитика `saved_toggled`, `shopping_list_item_added`, `shopping_list_item_checked`, `preferences_updated` только с агрегатами.

Функциональные гейты: `npm run test:unit` (packages/shared, ingest, api, mobile, web) — зелёные 201/201; `npm run build` — зелёный; `openspec validate --strict` — зелёный для трёх R4 changes.

**Следующий шаг:** R5 public beta — начать с `prepare-public-beta-operations`.
