import type { AnalyticsClient } from "@smartfood/shared";
import type { MobileCatalogueApi } from "../api/client.js";

export interface WrapCatalogueClientOptions {
  client: MobileCatalogueApi;
  track: AnalyticsClient["track"];
}

export function wrapCatalogueClient({ client, track }: WrapCatalogueClientOptions): MobileCatalogueApi {
  async function request<T>(endpoint: string, load: () => Promise<T>): Promise<T> {
    try {
      return await load();
    } catch (error) {
      track("api_error", { endpoint, status: resolveStatus(error) });
      throw error;
    }
  }

  return {
    cities: () => request("/cities", client.cities),
    filters: () => request("/filters", client.filters),
    retailers: (cityId) => request("/retailers", () => client.retailers(cityId)),
    products: (queryString) => request("/products", () => client.products(queryString)),
    product: (id) => request("/products", () => client.product(id)),
    barcodeLookup: (barcode, cityId) =>
      request("/products/by-barcode", () => client.barcodeLookup(barcode, cityId)),
  };
}

function resolveStatus(error: unknown): number {
  if (error instanceof Error) {
    const match = /^API\s+(\d{3})\s*:/.exec(error.message);
    if (match) {
      return Number(match[1]);
    }
  }
  return 0;
}
