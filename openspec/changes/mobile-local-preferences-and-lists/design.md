## Context

Mobile сейчас держит `installId` в JS-модуле (`apps/mobile/src/analytics/install-storage.ts`), никакой другой пользовательской активности не хранит. R3 baseline usability (docs/usability-beta.md) прямо помечает «ephemeral installId» долгом на R4. Expo 55 официально поддерживает `@react-native-async-storage/async-storage` (community package), а `expo-secure-store` — для секретов; для наших целей достаточно AsyncStorage.

## Decisions

### D1. `LocalStore` — тонкий интерфейс, версионированный namespace

```ts
interface LocalStore {
  read<T>(key: string, schema: ZodType<T>): Promise<T | null>;
  write<T>(key: string, value: T, schema: ZodType<T>): Promise<void>;
  remove(key: string): Promise<void>;
  clear(): Promise<void>;
}
```

Ключи всегда `smartfood:v1:<domain>:<name>` (`smartfood:v1:saved:products`, `smartfood:v1:list:items`, `smartfood:v1:preferences`, `smartfood:v1:install-id`). Все read'ы валидируются zod-схемой: испорченное значение → `null`, а не throw (мы уважаем оффлайн-first: одна порча не должна вешать приложение).

Прокидываем `LocalStore` через React context (`LocalStoreProvider`), в тестах — `createInMemoryLocalStore()`. `AsyncStorageLocalStore` — единственный адаптер, зависящий от нативного модуля; не импортируется в vitest тестах.

### D2. Модели — плоские, без нормализации

```ts
type SavedProduct = { productId: string; savedAt: string; cardSnapshot: ProductCardDto | null };
type ShoppingListItem = { id: string; productId: string | null; title: string; note?: string; checked: boolean; addedAt: string; checkedAt?: string };
type Preferences = { retailerCodes: RetailerCode[]; excludeFlags: IngredientFlagKey[]; maxPricePerUnit?: number; updatedAt: string };
```

Массивы сохраняются целиком (~10 KB) — приемлемо для AsyncStorage. Нет CRDT, нет транзакций: следующий write перезатирает.

### D3. Snapshot карточки — да, полный DTO — нет

`SavedProduct.cardSnapshot: ProductCardDto | null` даёт возможность показать «сохранён 3 дня назад» даже если продукт пропал из каталога. Полный `ProductDetailDto` не храним (снимок с офферами станет неточным через день).

### D4. Preferences → default catalogue filters

`PreferencesProvider` держит текущие preferences; `CatalogueApp` инициализирует `selectedRetailers`, `excludeFlags` из preferences при первом рендере. Пользователь всё ещё может переопределить их в текущей сессии; чтобы сохранить — жмёт «Сделать по умолчанию» на экране preferences. То есть каталог **не пересинхронизируется** с preferences автоматически (иначе слайдеры дёргаются); контракт: «preferences — стартовое состояние, а не runtime source of truth».

### D5. Навигация — расширяем существующий reducer, не тянем React Navigation

`catalogue-navigation.ts` дополняется `screen: "saved" | "list" | "preferences" | "scan"`. Header получает bottom-tab bar (одна floating панель c 4 табами) — не native tabs, а pure React Native `View` с Pressable для каждой вкладки. Причина: та же, что в R3 — не тащим `@react-navigation/*` до R5.

### D6. Аналитика — сохраняем PII-hygiene

Событий три: `saved_toggled`, `shopping_list_item_added`, `shopping_list_item_checked`, `preferences_updated`. Props:
- `saved_toggled({ action: "save" | "unsave" })` — без productId.
- `shopping_list_item_added({ hasProductId: boolean })` — не логируем title (пользователь может ввести имя, диету, лекарство).
- `shopping_list_item_checked({ checked: boolean })` — только флаг.
- `preferences_updated({ retailerCount, excludeFlagCount, hasMaxPrice })` — агрегаты, не значения.

### D7. Sync boundary — интерфейс есть, реализации нет

Добавляется тип `LocalDataMigration = { export(): Promise<LocalSnapshot>; import(snapshot: LocalSnapshot): Promise<void> }` в `apps/mobile/src/local-store/migration.ts`. Он не реализуется — только тип и `export` (pure JSON serializer). Комментарий явно фиксирует: cloud sync — R5+, opt-in only, после аккаунта. Никакого fetch-запроса в этом change нет.

## Tradeoffs / Risks

- AsyncStorage не транзакционный: одновременный write списка и checked-toggle может потерять update. Митигация: `LocalStore.write` использует `queueMicrotask`-serial FIFO очередь по ключу (простой mutex).
- Snapshot карточки замусоривает AsyncStorage при удалении товара из каталога. Митигация: SavedScreen показывает «Товар недоступен» и предлагает удалить.
- Пропущенные gestural affordances (swipe-to-delete): вне scope R4, добавим в R5.

## Non-goals

- Опциональный login, JWT, refresh flow.
- Экспорт в CSV / share sheet (можно, но не в R4).
- Локальные push-нотификации о цене.
- Web-версия.

## Windows / scrapers

Не затрагиваются: чисто mobile client + shared events.
