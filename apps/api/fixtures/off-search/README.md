# Open Food Facts fixture snapshots

Каждый файл — snapshot ответа OFF на конкретный поисковый запрос, потребляемый
`FixtureOffSearcher` из `@smartfood/ingest`. Схема файла:

```json
[
  {
    "barcode": "4600000000001",
    "name": "Молоко ультрапастеризованное 3,2%",
    "brand": "Простоквашино",
    "packageText": "950 мл"
  }
]
```

Имя файла = `fixtureSlug({ name, brand })`, где `fixtureSlug` нормализует
brand+name через `normalizeForSearch` (`ё → е`, whitespace → дефис) и
конкатенирует как `<brand>__<name>.json`.

CLI подхватит любой файл в этой папке; отсутствие файла для конкретного
продукта → пустой список кандидатов → `skip`.
