import { CatalogueApp } from "./src/catalog/index.js";
import { AnalyticsProvider } from "./src/analytics/index.js";

export default function App() {
  return (
    <AnalyticsProvider>
      <CatalogueApp />
    </AnalyticsProvider>
  );
}
