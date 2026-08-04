## Why

Milestone R4 (#5, задача #20): пользователь у полки должен уметь локально сохранить товары, задать простые предпочтения (магазины, категории, максимальная цена) и вести список покупок — без обязательной регистрации и без скрытой отправки на сервер. Сейчас mobile хранит installId в памяти (`install-storage.ts` — эphemeral), никакая пользовательская активность не выживает перезапуск.

## What Changes

- Добавить persistent storage-адаптер: `@react-native-async-storage/async-storage` для устройства + in-memory реализация для тестов; единый интерфейс `LocalStore` с методами `read`/`write`/`remove`/`clear` и версионированием ключа.
- Персистить `installId` (сейчас ephemeral) через тот же `LocalStore` — retention срез в usability аналитике перестанет обнуляться при рестарте.
- Модели локальных данных:
  - `SavedProduct`: `{ productId, savedAt, cardSnapshot: ProductCardDto | null }`; snapshot нужен для показа даже если товар пропал из каталога.
  - `ShoppingListItem`: `{ id, productId | null, title, note, checked, addedAt, checkedAt | null }`; `productId = null` для ручных строк «молоко».
  - `Preferences`: `{ retailerCodes: RetailerCode[], excludeFlags: IngredientFlagKey[], maxPricePerUnit?: number, updatedAt }`.
- UI:
  - Новая нижняя навигация: `catalog`, `saved`, `list`, `preferences` — реализована как расширение `catalogue-navigation` (без React Navigation).
  - «Save/Unsave» action на карточке товара, «Add to list» с полем количества.
  - Экран `SavedScreen` с фильтром по свежести и очисткой.
  - Экран `ShoppingListScreen` с чекбоксами, счётчиком неотмеченных, кнопкой «Отметить всё купленным».
  - Экран `PreferencesScreen` с чипами retailers/flags и полем `maxPricePerUnit`. Применение preferences к каталогу проходит через существующий `buildCatalogueQuery`.
- Аналитика: `saved_toggled({ action: "save" | "unsave" })`, `shopping_list_item_added({ hasProductId })`, `shopping_list_item_checked({ checked })`, `preferences_updated({ retailerCount, excludeFlagCount, hasMaxPrice })`. EAN и product IDs НЕ логируются в event props (потенциальный PII).
- Явный «sync boundary»: `LocalStore` — единственный контракт для хранения; будущий opt-in server sync подключится через тот же интерфейс. Никаких silent server-side писем не добавляем.

## Capabilities

### New Capabilities

- `mobile-local-persistence`: SavedProducts / ShoppingList / Preferences переживают перезапуск и работают без сети/аккаунта.
- `mobile-preferences-applied-to-catalogue`: пользовательские preferences применяются к каталогу по умолчанию.

### Modified Capabilities

- `mobile-catalogue-beta`: header навигация + preferences-driven default filters.
- `mobile-beta-analytics-instrumentation`: расширение словаря событий (без PII).

## Impact

- `apps/mobile/package.json`: `@react-native-async-storage/async-storage`.
- `apps/mobile/src/local-store/`: интерфейс + async-storage адаптер + in-memory для тестов + versioned key (`smartfood:v1:*`).
- `apps/mobile/src/saved/`, `src/shopping-list/`, `src/preferences/`: models + screens.
- `apps/mobile/src/analytics/install-storage.ts`: переезд на persistent адаптер.
- `apps/mobile/src/catalog/CatalogueApp.tsx`: preferences → default `selectedRetailers` / `excludeFlags`; «Save» action.
- `apps/mobile/src/navigation/catalogue-navigation.ts`: screens `saved | list | preferences`.
- `packages/shared/src/events/schema.ts`: три новых event names + props schemas.
- Roadmap stage: **R4**. Refs [#20](https://github.com/Hazyshades/SmartFood/issues/20); part of [#5](https://github.com/Hazyshades/SmartFood/issues/5).

## Non-goals

- Опциональный аккаунт и облачная синхронизация (граница описана, но не реализуется).
- Web-версия сохранений и списка.
- Расширенные бюджет-модели (за пределами `maxPricePerUnit`).
- Notifications, sharing и социальные функции.
- Барcode-скан → «добавить в список» одним действием (можно, но опционально через ссылку из `BarcodeResultScreen`; не жёсткое требование этого change).
