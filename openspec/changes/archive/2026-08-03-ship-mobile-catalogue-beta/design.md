## Context

Expo/React Native клиент (`apps/mobile`) уже сформирован: `CatalogueApp`, `FilterControls`, `ProductCard`, `ProductDetail`, `navigation/catalogue-navigation` — pure reducer с двумя экранами. R3 добавляет compare + analytics поверх того же shape, не переписывая существующие модули.

## Decisions

### D1. Comparison как третий экран навигации

`catalogue-navigation` уже описывает `screen: "catalogue" | "detail"`. Добавляется третий `screen: "compare"` с массивом `selectedProductIds` и pure-функциями `enterComparison`, `leaveComparison`, `toggleComparisonSelection` (последний использует shared reducer). Это сохраняет привычный контракт «reducer, а не setState» и делает back-жест внутри compare предсказуемым.

### D2. Compare как overlay, а не native stack

React Native stack navigation (React Navigation) в проект не подключён и до R4 не нужен: catalogue-navigation полностью управляет overlay-переходами. Compare открывается как `Modal`-стилизованный `View` поверх ScrollView. Явно: не подключаем `@react-navigation/*`, чтобы не грузить нативный код.

### D3. Ephemeral installId для R3, persistent — R4

`@react-native-async-storage/async-storage` требует нативной линковки, а Expo 55 без `expo-secure-store` тянет доп. модуль. Для R3 usability beta достаточно per-launch install id — метрика воронки не пострадает (сессии измеряются per-app-launch). В R4 добавим SecureStore/AsyncStorage поверх `InstallStorage` интерфейса без изменения аналитики.

### D4. Компоновка Comparison — вертикальная колонка на товар

Side-by-side 3 колонки на mobile viewport (< 480 px) — нечитабельно. Решение: 3 «карточки-колонки», разложенные вертикально, где сравнение фактов идёт по секциям (Цена, БЖУ, Флаги, Confidence). Это компромисс между «side-by-side» и «list»: пользователь скроллит колонки, но каждая секция очевидно параллельна для 2–3 товаров.

### D5. `api_error` через wrapper, не try/catch

По аналогии с web: `wrapCatalogueClient({ client, track })` перехватывает reject и шлёт `api_error(endpoint, status)`. Компоненты остаются без try/catch, кроме верхнего `setError`.

### D6. Touch targets и safe area

Все Pressable и Chip минимум 44×44 pt (Apple HIG). `ComparisonBar` использует `useSafeAreaInsets`? Нет — Expo `SafeAreaView` уже применяется в `App.tsx`, а sticky bar использует относительный layout, чтобы не тянуть `react-native-safe-area-context`. Тестируется на iPhone SE-класса viewport (320 px width).

## Tradeoffs / Risks

- Ephemeral installId немного искажает retention-срезы: user launching app second time будет с новым install id. В baseline usability beta (#18) отметим это явно.
- Comparison в вертикальной колонке — не «традиционный» side-by-side. Планируется проверить это в usability beta и, при необходимости, добавить horizontal-scroll в R4.
- Debounce поиска — 300 мс (та же константа, что web).

## Non-goals

- React Navigation, Deep Links (R4).
- `expo-camera`, barcode scan (R4).
- Персонализированные списки/аккаунт (R4).
- Web-клиент.

## Windows / scrapers

Не затрагиваются: чисто клиентские изменения.
