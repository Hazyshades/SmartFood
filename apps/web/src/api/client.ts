import { buildProductQuery, createCatalogueClient } from "@smartfood/shared";
import type { AnalyticsClient } from "@smartfood/shared";
import { wrapCatalogueClient } from "../analytics/wrap-catalogue-client.js";
import type { CatalogueApi } from "../analytics/wrap-catalogue-client.js";
import { resolveApiUrl } from "../api-url.js";
import { createSnapshotCatalogueApi } from "./snapshot-client.js";
import type { CatalogueSnapshot } from "./snapshot-client.js";

/**
 * `null` means "no API configured" and selects the build-time snapshot. The
 * previous localhost default silently produced an empty catalogue on every
 * static deployment, which is the failure this fallback removes.
 */
const API_URL = resolveApiUrl(import.meta.env.VITE_API_URL);

const SNAPSHOT_URL = `${import.meta.env.BASE_URL}catalogue.json`;

let snapshotPending: Promise<CatalogueSnapshot> | null = null;

async function loadSnapshot(): Promise<CatalogueSnapshot> {
  snapshotPending ??= fetch(SNAPSHOT_URL).then(async (response) => {
    if (!response.ok) {
      throw new Error(`Catalogue snapshot unavailable: HTTP ${response.status}`);
    }
    return (await response.json()) as CatalogueSnapshot;
  });
  return snapshotPending;
}

const base: CatalogueApi = API_URL
  ? (createCatalogueClient({ baseUrl: API_URL }) as unknown as CatalogueApi)
  : createSnapshotCatalogueApi(loadSnapshot);

export function createCatalogueApi(track?: AnalyticsClient["track"]): CatalogueApi {
  // Only the HTTP client can fail in a way worth reporting; the snapshot issues
  // no API request, so wrapping it would emit phantom api_error events.
  if (track !== undefined && API_URL !== null) {
    return wrapCatalogueClient(base as never, track);
  }
  return base;
}

export const api = createCatalogueApi();

export function buildCatalogueQuery(input: Parameters<typeof buildProductQuery>[0]): string {
  return buildProductQuery(input);
}

export { API_URL, base as catalogue };
