## Context

Kuper (`Korotko/out`, 5 282 продукта) и Пятёрочка (`pyaterochka/out`, catalog API) не отдают EAN. `Product.canonicalKey` уже поддерживает `barcode:<EAN>` как приоритетный ключ, но фактически используется `brand+name+package` fallback. R4 scan-путь бесплоден без EAN. Open Food Facts (OFF) — публичный источник с русскими продуктами и приемлемым покрытием; его поиск (`https://world.openfoodfacts.org/api/v2/search`) возвращает список кандидатов по `search_terms`+`brands_tags`.

## Decisions

### D1. Barcode confidence — не boolean

Confidence-модель повторяет `ConfidenceState` (`confirmed`/`likely`/`unknown`/`conflict`). `confirmed` — источник (ритейлер) прислал EAN напрямую (сейчас 0 случаев, но модель готова к появлению кросс-канальных источников). `likely` — fuzzy-match с OFF. `unknown` — нет EAN. `conflict` — два разных `Product.id` претендуют на один и тот же EAN.

### D2. Матчинг — детерминированная чистая функция

`matchBarcodeCandidates({ name, brand, packageText }, candidates: OffCandidate[])` возвращает `{ barcode, score }` или `null`. Скоринг:
- нормализация: lowercase, latin-cyr diff, удалить пунктуацию, split по whitespace;
- Jaccard по токенам названия (0.5×) + Jaccard по бренду (0.3×) + бонус за совпавший граммаж (0.2×);
- порог: `total >= 0.6`;
- разница между лучшим и вторым кандидатом должна быть `>= 0.1`, иначе `null` (низкая уверенность).

Функция pure, тесты полностью offline.

### D3. Fetcher — pluggable, не завязан на сеть

`interface OpenFoodFactsSearcher { search(input): Promise<OffCandidate[]> }` с двумя реализациями: `LiveOffSearcher` (HTTP) и `FixtureOffSearcher` (читает JSON снимки из `fixtures/off-search/<slug>.json`). CLI получает поисковик через флаг `--source live|fixture` (по умолчанию `fixture` для CI, `live` для локального обогащения).

### D4. Конфликт EAN — safe reset вместо merge

Если после enrichment два продукта получают один и тот же EAN, обоим ставим `barcode = null`, `barcodeConfidence = "conflict"`, `barcodeSource = null`. Причина: мы не готовы объединять два canonicalKey (потеряем историю офферов); а показывать пользователю неправильный товар — хуже, чем "не найдено". Конфликт фиксируется в отчёте enrichment; ручная разметка в будущем разрулит.

### D5. canonicalKey не пересчитываем задним числом

Если продукт уже upsertнут по `brand+name+package` fallback, а потом получает EAN, canonicalKey **остаётся** — иначе история офферов/наблюдений привязана к старому ключу. Только `barcode`/`barcodeSource`/`barcodeConfidence` заполняются. При следующем ingest уже с EAN на входе — новый продукт получит `barcode:<EAN>` (текущее поведение сохраняется).

### D6. Data-health barcode coverage — по офферам, не по продуктам

Как и прочие coverage-метрики в data-health, agregat по офферам в городе: `barcodeCoverage = offersWithBarcodeProduct / totalOffers`. Это делает срез сопоставимым с freshness/nutrition и отражает пользовательский impact (сколько «полочных» товаров сейчас находятся сканом).

## Tradeoffs / Risks

- Fuzzy-match даёт false positives; порог 0.6 + delta 0.1 — консервативный, но не идеальный. Метрика `conflict` покажет проблемы, а `barcodeConfidence=likely` в UI явно объясняет пользователю неопределённость.
- OFF search API rate-limits (~10 rps); enrichment CLI делает батчи и `--sleep-ms`. Не блокирует seed.
- Fixture-based тесты не проверяют реальный OFF: снимки нужно обновлять. Приемлемо для R4; live smoke — в R5.

## Non-goals

- Кросс-канальный EAN provider (GS1, retailer product cards) — future.
- ML/embeddings-матчинг — избыточно для 5k товаров.
- Автоматический периодический enrichment — CLI on-demand достаточно для R4.

## Windows / scrapers

Файловые пути через `path.join`; fixture-снимки лежат в `fixtures/off-search/*.json` (относительно корня API). Никакого browser-профиля не требуется. CLI работает из внешнего CWD (использует `SMARTFOOD_DATA_ROOT`).
