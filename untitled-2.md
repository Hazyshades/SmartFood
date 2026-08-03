
# Матрица покрытия ТЗ 4.1.1 «Выдача поручения» ↔ автотест

**ТЗ:** [4.1.1 Выдача поручения](https://ddsm-confluence.digdes.com/pages/viewpage.action?pageId=463518559)  
**Локальный doc:** `docs/medo/IEDMS/МЭДО_3.0/4._ЭС_Транспортный_контейнер_с_ЦП_(3.0)/4.1_Входящий_пакет_ЦП/4.1.1_Выдача_поручения/4.1.1_Выдача_поручения.md`  
**Тест:** `tests/integration/test_incoming_3_0_digital_issue_order.py`  
**Сценарий:** `testdata/scenarios/incoming_3_0_digital_issue_order.yaml` → `incoming-3.0-digital-issue-order-baseline`  
**Пакет:** `testdata/3.0_digital/issue_order_baseline` (ДЭВ 3.0)  
**Дата:** 22.07.2026 (обновлено: OpenSpec `digital-issue-order-rk-depth-3-1-3-3`)  

**Метод:** [requirements-analysis](https://inaodeng.com/en/qaskills/requirements-analysis/) — декомпозиция ТЗ на бизнес-правила, исключения и проверяемые исходы; сопоставление с фактическими assertions теста.

> **rk-depth (этот файл):** усилены 3.1-03 Importance, 3.3 Hidden+ParamType, Content из passport; **без** скачивания CreateCardFile / digital.xml по CardRef.

---

## Легенда

| Статус | Значение |
|--------|----------|
| ✅ **Совпадает** | Требование ТЗ явно проверяется в текущем тесте |
| 🟡 **Частично** | Есть косвенная/упрощённая проверка, не все ветки/атрибуты |
| ❌ **Нет** | В тесте не проверяется |
| ⚪ **Вне scope v1** | Зафиксировано как Non-Goal в OpenSpec (`incoming-3-0-digital-issue-order-tests`) |

**Тип контейнера в текущем тесте:** только **ДЭВ** (не ЦД ГосЭДО).

---

## Сводка покрытия

| Группа ТЗ | Всего проверок | ✅ | 🟡 | ❌ / ⚪ |
|-----------|----------------|----|----|--------|
| Предусловия / маршрутизация (п.0, 2, 5) | 8 | 0 | 1 | 7 |
| XSD-валидация (п.2.1–2.2) | 5 | 1 | 0 | 4 |
| Создание РК и файлы (п.3.1–3.3) | 8 | 5 | 1 | 2 |
| Связи additional (п.3.4) | 6 | 0 | 0 | 6 |
| needRegistration / комментарий (п.3.5–3.6) | 5 | 2 | 0 | 3 |
| Внешняя резолюция (п.4) | 10 | 4 | 2 | 4 |
| Fallback / негативы (п.5) | 4 | 0 | 0 | 4 |
| Сопутствующее (1.2 / квитанция / журнал) | 4 | 2 | 1 | 1 |
| **Итого** | **50** | **14** | **6** | **30** |

Текущий тест — **golden-path ДЭВ**: один happy-path при корректно настроенном стенде. Негативные ветки, ЦД, multi-RK, связи и patch конфига в v1 не входят.

---

## 0. Предусловия входа в сценарий «Выдача поручения»

| ID | Проверка из ТЗ | Что должно наблюдаться | В тесте | Где / комментарий |
|----|----------------|------------------------|---------|------------------|
| P-01 | `acceptDigitalDocuments=true` | Цифровой поток включён | ⚪ | Конфиг стенда предполагается; тест конфиг не патчит |
| P-02 | ДЭВ + `digital.xml` (`//container/document/dataFile`) | Пакет с dataFile обрабатывается как ЦП | 🟡 | Baseline-пакет содержит `digital.xml`; явной assert на `dataFile` нет |
| P-03 | ЦД + container = «Цифровой документ ГосЭДО» | Отдельный путь ЦД | ❌ / ⚪ | Non-Goal v1 |
| P-04 | XSLT `transformIncomingProcess` → `event = "Выдача поручения"` | Вход в п.2.1, не в п.5 | 🟡 | Косвенно: успех пути ЦП; event в логе/результате XSLT не assert'ится |
| P-05 | `event ≠ "Выдача поручения"` и не другое поддерживаемое → п.5 | Fallback | ❌ / ⚪ | Нет негативного сценария |

---

## 1. Получение пакета (п.1)

| ID | Проверка из ТЗ | В тесте | Где / комментарий |
|----|----------------|---------|------------------|
| 1-01 | Получение содержимого контейнера (файлы, штампы, ЭП) + проверки РК по 1.2 | 🟡 | SSH upload + создание РК; детальная логика 1.2 не покрыта этим тестом |
| 1-02 | Успешное создание входящей РК | ✅ | `wait_for_incoming_document_id` — этап «3. Ожидание создания РК» |

---

## 2. Определение события и XSD (п.2, 2.1, 2.2)

| ID | Проверка из ТЗ | Ожидаемый исход | В тесте | Где / комментарий |
|----|----------------|-----------------|---------|------------------|
| 2-01 | Применение `transformIncomingProcess` к digital.xml | event определён | ❌ | Нет проверки результата XSLT / лога event |
| 2-02 | `xsdSchemasStorePath` не задан → валидацию не делать, к п.3 | Skip валидации | ❌ / ⚪ | Нужен сценарий с patch конфига |
| 2-03 | В папке нет ни одной нужной XSD → abort, лог про «Не найдены файлы xsd-схем…», пакет в ошибки | Ошибка без РК (или прерывание) | ❌ / ⚪ | Негатив |
| 2-04 | Валидация успешна → лог «…успешно выполнена» + docUid | Строка в логе МЭДО | ✅ | `assert_xsd_validation_log` |
| 2-05 | Валидация не пройдена → лог «…не пройдена», затем п.3 | РК создаётся + warning | ❌ / ⚪ | Негатив; тест при failure-строке падает |
| 2-06 | При failed XSD — комментарий в РК: «ВНИМАНИЕ! Валидация файла digital.xml не выполнена.» | Comment на РК | ❌ / ⚪ | Негатив |

---

## 3. Создание РК и отличия для ЦП (п.3)

### 3.1 HTML «Цифровое поручение.html»

| ID | Проверка из ТЗ | В тесте | Где / комментарий |
|----|----------------|---------|------------------|
| 3.1-01 | XSLT `transformIncomingDigitalDocument` → HTML с именем **«Цифровое поручение.html»** | ✅ | `assert_allfiles_order` + `html_file_name` |
| 3.1-02 | Для ДЭВ: HTML **вторым** после основного PDF (замена digital.xml как вложения) | ✅ | Порядок: `text_file` → HTML → attachments → visualization |
| 3.1-03 | Значимость HTML как у приложений (`attachmentImportance`) | ✅ | `assert_attachment_importance`; YAML `attachment_importance: 3` (стенд `attachmentImportance=3`) |
| 3.1-04 | Содержимое HTML соответствует полям digital.xml (результат XSLT) | ✅ | `assert_digital_html_content` + якоря из YAML/пакета |
| 3.1-05 | Нет XSLT / нет настройки → HTML не создаётся, лог «Преобразование для digital.xml не найдено…» | ❌ / ⚪ | Негатив по конфигу |
| 3.1-06 | Для ЦД — HTML по правилам 5.2.3 | ❌ / ⚪ | ЦД out of scope |

### 3.2 Несколько РК

| ID | Проверка из ТЗ | В тесте | Где / комментарий |
|----|----------------|---------|------------------|
| 3.2-01 | Первая РК — AddFiles; последующие — `CopyFilesToDocument` (в т.ч. HTML) | ❌ / ⚪ | Multi-RK Non-Goal v1 |
| 3.2-02 | На каждой из нескольких РК — те же цифровые свойства/файлы | ❌ / ⚪ | Multi-RK |

### 3.3 Свойство IncDigitalResolution

| ID | Проверка из ТЗ | В тесте | Где / комментарий |
|----|----------------|---------|------------------|
| 3.3-01 | CreateCardFile: LocalName=`digital`, type=`xml`, content=digital.xml | 🟡 | Value + DisplayValue + `ParamType=12` (CardRef); **байты / LocalName / type не assert** — метод GetFileFromCardFile в ТК не найден |
| 3.3-02 | Свойство РК `IncDigitalResolution` (CardRef, hidden) на **каждой** созданной РК | ✅ | `assert_inc_digital_resolution_ready` (одна РК) |
| 3.3-03 | `hidden = true` | ✅ | REST `Hidden=true` в `assert_inc_digital_resolution_ready` |

### 3.4 Связи по `additional`

| ID | Проверка из ТЗ | В тесте | Где / комментарий |
|----|----------------|---------|------------------|
| 3.4-01 | Непустой `additional` + один source → поиск по pattern без LocalOrg + `CreateLinkByID` | ❌ / ⚪ | Links Non-Goal v1 |
| 3.4-02 | Несколько sources + коллекция guid → поиск **с LocalOrg** | ❌ / ⚪ | |
| 3.4-03 | Pattern не задан → поиск не выполнять | ❌ / ⚪ | |
| 3.4-04 | Ничего не найдено → РК без связей | ❌ / ⚪ | |
| 3.4-05 | `incDigitalResolutionLinkType` не задан → лог про отсутствие настройки, связи не ставить | ❌ / ⚪ | |
| 3.4-06 | Пустой `additional` → поиск не выполнять | ❌ / ⚪ | |

### 3.5 needRegistrationDigital

| ID | Проверка из ТЗ | В тесте | Где / комментарий |
|----|----------------|---------|------------------|
| 3.5-01 | `needRegistrationDigital=true` → property `needRegistration=1` у записи «МЭДО_Документ» | ✅ | БД: `assert_need_registration_property(..., 1)` |
| 3.5-02 | `needRegistrationDigital=false` → `needRegistration=0` | ❌ | Нет сценария с false |
| 3.5-03 | Признак не вернулся → property не писать | ❌ | Нет сценария |

### 3.6 ЦД annotation + failed XSD comment

| ID | Проверка из ТЗ | В тесте | Где / комментарий |
|----|----------------|---------|------------------|
| 3.6-01 | ЦД без `//digital/content` → `document.annotation = "Выдача поручения"` | ❌ / ⚪ | ЦД |
| 3.6-02 | Failed XSD → комментарий на РК (см. 2-06) | ❌ / ⚪ | Негатив |
| 3.6-03 | Content РК содержит текст поручения (для ДЭВ — через XSLT card registration) | ✅ | `passport_description` из `//requisites/description` (логика 1.2); `assert_document_content_from_passport` |

---

## 4. Внешняя резолюция и process UID (п.4)

| ID | Проверка из ТЗ | В тесте | Где / комментарий |
|----|----------------|---------|------------------|
| 4-01 | Задана `transformIncomingResolution` → обработка по каждой РК | 🟡 | Косвенно: резолюция создана; наличие настройки не проверяется |
| 4-02 | Определение executorId (один / несколько sources) | ❌ | Не assert'ится |
| 4-03 | `addDigitalResolution=true` + непустой XML → CreateResolution | 🟡 | Факт наличия Parts; настройка/вызов метода не проверяются |
| 4-04 | Пустой XML от transform → резолюцию не создавать | ❌ / ⚪ | Негатив |
| 4-05 | Signer: participant.`externalResolutionSignatory` → instances → не передавать | ❌ | Signer в REST не проверяется |
| 4-06 | Part: Control, ControlTerm, RegNumberText, PartText, PartNumber | ✅ (частично атрибуты) | `RegNumberText`, `ControlTerm`, `PartText`, `Control=4`; **PartNumber** и **State** не assert |
| 4-07 | Автор задания отражён в Part (через PartText) | ✅ | `resolution_author` / PartText contains author |
| 4-08 | `Part.id` (process ids) **не** передавать в объект Resolution | ❌ | Не проверяется отсутствие id в Part |
| 4-09 | Независимо от `addDigitalResolution`: свойство `incDigitalProcessUid` (collection, hidden) | ✅ | `assert_inc_digital_process_uid` |
| 4-10 | Пустой XML → `incDigitalProcessUid` не добавлять | ❌ / ⚪ | Негатив |
| 4-11 | Несколько пунктов / несколько process UID в коллекции | ❌ | В YAML один UID |
| 4-12 | Ошибка CreateResolution → запись в лог | ❌ / ⚪ | Негатив |

---

## 5. Fallback (п.5)

| ID | Проверка из ТЗ | В тесте | Где / комментарий |
|----|----------------|---------|------------------|
| 5-01 | `acceptDigitalDocuments=true`, но нет digital.xml / dataFile → обычный ДЭВ 1.2 | ❌ / ⚪ | |
| 5-02 | `acceptDigitalDocuments=false` / не задан → обычный ДЭВ 1.2 | ❌ / ⚪ | |
| 5-03 | Неподдерживаемый event для ЦД → лог «Полученное событие… не поддерживается», пакет в ошибки, без РК | ❌ / ⚪ | ЦД |
| 5-04 | Неподдерживаемый event для ДЭВ → обработка как 1.2 без цифровых отличий | ❌ / ⚪ | |

---

## Сопутствующие проверки (не уникальны для 4.1.1, но есть в тесте)

| ID | Проверка | Связь с ТЗ | В тесте |
|----|----------|------------|---------|
| S-01 | Журнал REST: тип МЭДО_Документ, Status=2, Message=«Документ принят» | п.3 «остальные пункты… квитанция/журнал» + 1.2 | ✅ |
| S-02 | БД CommunicationHistory + Version=3.0 | сопутствующее наполнение | ✅ |
| S-03 | Visualization PDF в allfiles | логика добавления файлов 1.2 / ДЭВ | 🟡 (есть в order-assert) |
| S-04 | Положительная квитанция / исходящий receipt | явно в п.3 финал | ❌ |

---

## Что именно проверяет текущий тест (checklist ↔ ТЗ)

| # | Шаг Allure / assertion | Пункт ТЗ | Статус |
|---|------------------------|----------|--------|
| 1 | Копия baseline + уникальные msgUid/docUid | инфраструктура | — |
| 2 | SSH upload | п.1 | 🟡 |
| 3 | Лог: РК создана | п.3 / 1.2 | ✅ |
| 4 | Лог: XSD «успешно выполнена» | **п.2.2** | ✅ |
| 5 | `IncDigitalResolution` Hidden + ParamType=12 | **п.3.3** | ✅ |
| 6 | `incDigitalProcessUid` | **п.4.4** | ✅ |
| 7 | Content из passport description | **п.3.6-03 / 1.2** | ✅ |
| 8 | allfiles: pdf → HTML → attachments → visualization | **п.3.1** (+1.2) | ✅ |
| 8a | Importance HTML = attachments = 3 | **п.3.1-03** | ✅ |
| 9 | HTML-якоря из digital.xml | **п.3.1** | ✅ |
| 10 | Resolution: RegNumberText | **п.4.3.2** | ✅ |
| 11 | Resolution: ControlTerm | **п.4.3.2** | ✅ |
| 12 | Resolution: PartText | **п.4.3.2** | ✅ |
| 13 | Resolution: автор в PartText | **п.4.3.2** / digital.xml | ✅ |
| 14 | Resolution: Control=4 | **п.4.3.2** | ✅ |
| 15 | Журнал REST МЭДО_Документ | п.3 финал / 1.2 | ✅ |
| 16 | БД Version | сопутствующее | ✅ |
| 17 | БД needRegistration=1 | **п.3.5.2** | ✅ |

---

## Непокрытые зоны (приоритет по риску)

Метод: impact × волатильность конфига ([requirements-analysis](https://inaodeng.com/en/qaskills/requirements-analysis/)).

| Приоритет | Зона | Почему важно | Рекомендуемый следующий сценарий |
|-----------|------|--------------|----------------------------------|
| **P0** | XSD fail → комментарий + лог «не пройдена», РК всё же создана | Ломает доверие к данным ЦП | `digital-issue-order-xsd-fail` |
| **P0** | Нет XSD в store → abort + текст лога ТЗ | Полный stop обработки | `xsd-schemas-missing` |
| **P1** | `needRegistrationDigital=false` → Value=0 | Симметричная ветка 3.5 | YAML override / другой digital.xml |
| **P1** | Связи `additional` (3.4.1) | Регресс связей с документами-основаниями | Нужны pre-seeded ExtDocumentID + REST links |
| **P1** | Нет HTML-трансформа → лог и отсутствие файла | Конфиг-зависимость 3.1 | Patch/restore `transformIncomingDigitalDocument` |
| **P2** | ЦД ГосЭДО путь | Другой транспорт и п.3.6 | Отдельный пакет + сценарий |
| **P2** | Multi-RK + CopyFilesToDocument | Операторство / несколько sources | ⚪ пока Non-Goal |
| **P2** | Fallback п.5 (`acceptDigitalDocuments=false`) | Маршрутизация | Config patch |
| **P3** | Signer / PartNumber / State | Детали объекта Resolution | Расширение REST asserts |
| **P3** | CreateCardFile LocalName/type/байты digital.xml | Нет REST GetFileFromCardFile | Spike при появлении API |

---

## Неоднозначности ТЗ (для уточнения)

1. **П.2.2 vs комментарий:** при failed XSD — «перейти к п.3» и добавить комментарий; при «не найден ни один XSD» (п.2.1) — **прервать**. Граница «не найден ни один» vs «не найден хотя бы один из нескольких» в 2.2 стоит уточнить у аналитика.
2. **П.4.3 vs 4.4:** резолюция зависит от `addDigitalResolution`; `incDigitalProcessUid` — **независимо**. Тест сейчас проверяет оба исхода сразу (стенд с `addDigitalResolution=true`).
3. **Тип контейнера:** тест только ДЭВ; формулировки ТЗ для ЦД (annotation, fallback-лог) не валидируются.
4. **CreateCardFile bytes:** LocalName/type содержимого digital.xml по CardRef отложены — метод получения файла в ТК не найден.

---

## Вывод

Текущий `test_incoming_3_0_digital_issue_order` закрывает **позитивный ДЭВ golden-path** по ключевым отличиям 4.1.1:

- успех XSD (2.2),
- HTML вторым + контент + **Importance=attachmentImportance** (3.1),
- `IncDigitalResolution` Hidden + ParamType CardRef (3.3; без байтов cardfile),
- Content из passport description (3.6-03 / 1.2),
- `needRegistration=1` (3.5.2),
- внешняя резолюция + `incDigitalProcessUid` (4.3 / 4.4),
- журнал МЭДО.

**Не совпадают / не покрыты:** почти все негативы и конфиг-ветки (2.1 abort, 2.2 fail+comment, 3.1 без XSLT, 3.4 links, 3.5 false, п.5 fallback), ЦД, multi-RK, Signer/PartNumber/State, байты CreateCardFile.

Это согласовано с OpenSpec Non-Goals; матрица выше — backlog для следующих сценариев.

```

