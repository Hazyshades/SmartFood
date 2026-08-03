import type { AnalyticsClient, CatalogueClient } from "@smartfood/shared";

export interface CatalogueApi {
  cities: CatalogueClient["getCities"];
  filters: CatalogueClient["getFilters"];
  retailers: CatalogueClient["getRetailers"];
  products: CatalogueClient["getProducts"];
  product: CatalogueClient["getProduct"];
}

/** Adds one API-failure event without changing catalogue errors or return values. */
export function wrapCatalogueClient(client: CatalogueClient, track: AnalyticsClient["track"]): CatalogueApi {
  function reportFailure(error: unknown, fallbackEndpoint: string) {
    const match = error instanceof Error ? /^API (\d+): (.*)$/.exec(error.message) : null;
    const endpoint = match?.[2].split("?", 1)[0] || fallbackEndpoint;
    const status = match?.[1] === undefined ? 0 : Number(match[1]);
    track("api_error", { endpoint, status: Number.isFinite(status) ? status : 0 });
  }

  function wrap<T>(request: Promise<T>, fallbackEndpoint: string): Promise<T> {
    return request.catch((error: unknown) => {
      reportFailure(error, fallbackEndpoint);
      throw error;
    });
  }

  return {
    cities() {
      return wrap(client.getCities(), "/cities");
    },
    filters() {
      return wrap(client.getFilters(), "/filters");
    },
    retailers(cityId) {
      return wrap(client.getRetailers(cityId), "/retailers");
    },
    products(queryString) {
      return wrap(client.getProducts(queryString), "/products");
    },
    product(id) {
      return wrap(client.getProduct(id), `/products/${encodeURIComponent(id)}`);
    },
  };
}
