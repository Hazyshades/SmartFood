import { CatalogueApp } from "./src/catalog/index.js";
import { AnalyticsProvider } from "./src/analytics/index.js";
import { LocalStoreProvider } from "./src/local-store/index.js";
import { PreferencesProvider } from "./src/preferences/index.js";
import { SavedProvider } from "./src/saved/index.js";
import { ShoppingListProvider } from "./src/shopping-list/index.js";

export default function App() {
  return (
    <LocalStoreProvider>
      <AnalyticsProvider>
        <PreferencesProvider>
          <SavedProvider>
            <ShoppingListProvider>
              <CatalogueApp />
            </ShoppingListProvider>
          </SavedProvider>
        </PreferencesProvider>
      </AnalyticsProvider>
    </LocalStoreProvider>
  );
}
