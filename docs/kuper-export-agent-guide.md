# Kuper / Korotko: экспорт состава и КБЖУ

## Единственный поддерживаемый контур

```text
Kuper (браузер / CDP)
  → Korotko.fetch_category / Korotko.fetch_all
  → Korotko/out/**/*.json
  → Korotko.validate_export
  → packages/ingest (KuperKorotkoAdapter)
```

`Korotko/out` — единственный источник для ingest. `kuper/data` — архив
прошлой выгрузки: им можно пользоваться только как аварийным списком URL, но
не как источником состава или КБЖУ.

## Запуск

Установить зависимость и браузер Playwright:

```powershell
python -m pip install -r requirements.txt
python -m playwright install chromium
```

Сначала пересобрать каталог задач. Команда проверяет фактические JSON в
`Korotko/out`, поэтому пустые, частичные и упёршиеся в старый лимит 500
категории становятся `partial`, а не `done`.

```powershell
python -m Korotko.build_catalog
```

Kuper может показать anti-bot страницу при headless-запуске. Для реальной
выгрузки откройте отдельный локальный профиль Edge и, если потребуется,
пройдите проверку вручную:

```powershell
& "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" `
  --remote-debugging-port=9222 `
  --user-data-dir="$env:LOCALAPPDATA\SmartFood\kuper-edge\browser-profile" `
  https://kuper.ru/
```

После этого сначала проверьте одну незавершённую категорию:

```powershell
python -m Korotko.fetch_all --scope incomplete --only-section bakaleya --only-category sakhar-sol --cdp-url http://127.0.0.1:9222
```

Для полного повторного экспорта всех категорий используйте команду ниже.
По умолчанию `--max-products 0`, то есть лимита на число товаров нет. Старые
записи автоматически переизвлекаются как 2.1, а уже проверенные записи 2.1
сохраняют безопасное возобновление.

```powershell
python -m Korotko.fetch_all --scope incomplete --cdp-url http://127.0.0.1:9222
```

После прогона выгрузка должна пройти строгую проверку:

```powershell
python -m Korotko.validate_export --strict
```

Код `3` у `fetch_category`, `fetch_all` или валидатора означает не падение
скрипта, а незавершённые/непроверенные данные: категории можно безопасно
перезапустить. Код `75` означает anti-bot и требует паузы либо ручной
проверки в браузере.

## Что сохраняется по товару

Каждая запись `products[]` содержит URL и `external_id`, название, цену,
состав, характеристики, описание, фото и КБЖУ. Новая версия добавляет:

```json
{
  "extractor_version": "2.1",
  "observed_page_url": "https://kuper.ru/products/123-example",
  "composition": "…",
  "composition_source": "ld_json.additionalProperty.Состав",
  "nutrition": {
    "basis_g": 100,
    "protein_g": 3.0,
    "fat_g": 2.5,
    "carb_g": 4.7,
    "kcal_per_100g": 55.0,
    "fields": {
      "protein_g": {
        "source": "general_info",
        "raw_label": "Белки",
        "raw_text": "3 г",
        "confidence": "confirmed"
      }
    },
    "confidence": "confirmed"
  },
  "quality": {
    "composition": "present",
    "nutrition": "complete"
  }
}
```

## Правила качества

- `done` означает, что листинг дошёл до явного конца, все его карточки
  обработаны, URL открытой карточки совпал с запрошенным товаром и в файле нет
  product-errors. `partial` нельзя считать полной категорией.
- Лимит товаров, остановка скролла без маркера конца, пустой листинг,
  неполные детали и ошибки товара дают `partial`.
- КБЖУ принимаются только из явно обозначенной пищевой ценности **на 100 г**
  и сохраняют происхождение поля. «Жирность», насыщенные жиры, сахар,
  клетчатка, аминокислоты и значения «на порцию» не подменяют БЖУ.
- `KuperKorotkoAdapter` дедуплицирует товары по `external_id`, оставляет все
  связи с категориями и принимает КБЖУ из выгрузок **2.1 и 2.2** с базой
  на 100 г и подтверждением каждого заполненного поля. Неизвестные значения
  остаются пустыми, а не заменяются нулями.
- `Korotko/validate_export.py` создаёт `Korotko/export-report.json` с
  очередями на повторную обработку: нет состава, нет полного КБЖУ,
  заглушка-название, ошибки категорий и дубликаты.
- Исторические файлы до 2.1 намеренно считаются `partial`: их надо
  переэкспортировать, а не «долечивать» старые числа КБЖУ. Supervisor завершает
  работу с кодом 0 только после `validate_export --strict`.

## Безопасность

Профили браузера не должны находиться в Git. `profiles/` и старые локальные
profile-папки в `.gitignore`; скрипты по умолчанию используют
`smartfood_paths.default_browser_profile` вне репозитория
(`%LOCALAPPDATA%\SmartFood\<component>\browser-profile` на Windows).

История Git очищена от browser profiles и локальных logs/resume/progress
(см. [browser-profiles.md](./browser-profiles.md), issue #7). Ранее
закоммиченные Cookies/Login Data считайте скомпрометированными: перелогиньтесь
и отзовите сессии при необходимости.
