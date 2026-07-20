# Kuper: общий прогресс по категориям

Последнее обновление: `2026-04-27`.
Точная проверка каталога выполнена автоматически через `__NEXT_DATA__`:
- `kuper_catalog_tree.json`
- `kuper_catalog_tree.md`

## Что уже выгружено

- [x] Рыба, икра, дары моря (`kuper_fish_section/`, listing)
- [x] Рыба, икра, дары моря (`kuper_fish_section_details/`, listing+details)

## Все существующие верхнеуровневые категории и статус (точно проверено)

- [x] Рыба, икра, дары моря
- [ ] Овощи, фрукты
- [ ] Орехи, сухофрукты, семечки
- [ ] Сладости
- [ ] Молоко, сыр, яйца, растительные продукты
- [ ] Мясо, птица
- [ ] Колбасы, сосиски, деликатесы
- [ ] Заморозка
- [ ] Макароны, крупы, мука
- [ ] Хлеб, хлебцы, выпечка
- [ ] Готовая еда
- [ ] Вода, соки, напитки
- [ ] Чай, кофе
- [ ] Соусы, специи, масла
- [ ] Чипсы, снеки, сухофрукты
- [ ] Консервы, соленья, варенье
- [ ] Подарочные корзины

Итого проверено верхнеуровневых категорий: **17**.

## Подразделы каждой категории

Полный список подразделов по каждой категории (например, для `Овощи, фрукты`: `Овощи`, `Фрукты`, `Ягоды` и т.д.) находится в:
- `kuper_catalog_tree.md`

## Что ещё нужно выгрузить

- [x] Автоматически собрать задания по всем разделам из `kuper_catalog_tree.json`.
- [x] Подготовить оркестратор запуска `listing+details` по manifest.
- [ ] Прогнать оставшиеся разделы через `--skip-done`.

## Новый поток запуска (все разделы)

1) Сгенерировать задания и manifest:

`python tools/kuper/kuper_build_section_jobs.py --catalog kuper_catalog_tree.json --output-dir kuper_section_jobs`

2) Запустить один раздел в `listing+details`:

`python tools/kuper/kuper_fetch_all_details.py --manifest kuper_section_jobs/manifest.json --only-section ovoshchi-frukti --cdp-url http://127.0.0.1:9222 --max-products 500`

3) Продолжить выгрузку всех оставшихся разделов (с пропуском готовых):

`python tools/kuper/kuper_fetch_all_details.py --manifest kuper_section_jobs/manifest.json --skip-done --cdp-url http://127.0.0.1:9222 --max-products 500`

## Где смотреть прогресс

- Общий прогресс: `kuper_all_details_progress.md`
- Общий индекс: `kuper_all_details_index.json`
- Задания по разделам: `kuper_section_jobs/manifest.json`
