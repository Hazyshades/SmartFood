import { createRoot } from "react-dom/client";
import { App, PhonePreview } from "./catalog/index.js";
import { AnalyticsProvider } from "./analytics/index.js";
import "./styles.css";

function Root() {
  const params = new URLSearchParams(window.location.search);
  if (window.location.pathname === "/preview/mobile") return <PhonePreview />;
  return <App embedded={params.get("embed") === "1"} />;
}

createRoot(document.getElementById("root")!).render(
  <AnalyticsProvider>
    <Root />
  </AnalyticsProvider>,
);
