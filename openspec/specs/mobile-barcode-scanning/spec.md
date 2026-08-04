# mobile-barcode-scanning Specification

## Purpose
TBD - created by archiving change introduce-barcode-lookup. Update Purpose after archive.
## Requirements
### Requirement: Camera permission is requested and denied path is usable

Первый вход в `BarcodeScannerScreen` SHALL инициировать запрос permission через `expo-camera`; при `denied`/`undetermined` экран SHALL показывать fallback с manual TextInput и подсказкой «Откройте настройки — Камера — SmartFood», а не пустой чёрный вьюпорт. Событие `barcode_scan_denied(reason: "permission" | "unavailable")` SHALL быть отправлено ровно один раз на сессию, независимо от количества повторных попыток.

#### Scenario: First entry requests permission
- **WHEN** пользователь впервые открывает scanner
- **THEN** вызывается `requestPermissionsAsync` из `expo-camera` и рендерится «Разрешить доступ к камере» с CTA, а не сразу CameraView

#### Scenario: Denied permission does not brick the flow
- **WHEN** permission отклонён
- **THEN** экран показывает manual-ввод, отправляется один `barcode_scan_denied({ reason: "permission" })`, а user может ввести EAN руками и получить результат

### Requirement: Successful scan debounces repeats and surfaces provenance

При успешном скане SHALL отправляться `barcode_scan_started({ source: "camera" | "manual" })`, затем `barcode_lookup_completed({ match, confidence, source })`. Повтор того же EAN в течение 1500 мс SHALL игнорироваться (без дополнительных событий и без повторного запроса). Result-экран SHALL показывать метку источника (`«Из нашего каталога»` для `local`, `«Из Open Food Facts»` для `external`, `«Не найдено»` для `none`) и confidence.

#### Scenario: Immediate rescan of same code is ignored
- **WHEN** камера подряд считывает один и тот же EAN дважды за 1500 мс
- **THEN** отправляется ровно один `barcode_scan_started` и один `barcode_lookup_completed`

#### Scenario: Local match shows catalogue provenance
- **WHEN** endpoint вернул `match = "local"`, `confidence = "confirmed"`
- **THEN** result-экран содержит явную метку «Из нашего каталога» и confidence-бейдж «подтверждено»

#### Scenario: External fallback shows OFF provenance and no prices
- **WHEN** endpoint вернул `match = "external"`
- **THEN** result-экран содержит метку «Из Open Food Facts» и явное сообщение «Локальных цен нет», без пустых слотов офферов

### Requirement: Manual input is always available

`BarcodeScannerScreen` SHALL всегда рендерить `TextInput` для ручного ввода EAN, независимо от статуса камеры; ручной поиск SHALL проходить через тот же lookup-эндпоинт и генерировать те же события с `source: "manual"`.

#### Scenario: Manual input in a simulator without camera
- **WHEN** пользователь на устройстве без камеры вводит EAN и нажимает «Найти»
- **THEN** запрос идёт на тот же lookup endpoint, `barcode_scan_started({ source: "manual" })` отправляется, и result-экран отображает ответ

