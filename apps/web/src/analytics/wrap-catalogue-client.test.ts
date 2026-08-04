import { describe, expect, it } from "vitest";
import type { AnalyticsClient, CatalogueClient } from "@smartfood/shared";
import { wrapCatalogueClient } from "./wrap-catalogue-client.js";

function failingCatalogue(message: string): CatalogueClient {
  return {
    baseUrl: "https://api.example.test/v1",
    async getJson<T>() {
      throw new Error(message);
    },
    async getCities() {
      throw new Error(message);
    },
    async getFilters() {
      throw new Error(message);
    },
    async getRetailers() {
      throw new Error(message);
    },
    async getProducts() {
      throw new Error(message);
    },
    async getProduct() {
      throw new Error(message);
    },
    async getBarcodeLookup() {
      throw new Error(message);
    },
  };
}

describe("wrapCatalogueClient", () => {
  it("emits one API error with the failing products endpoint and status", async () => {
    const events: Array<{ name: string; props: Record<string, unknown> | undefined }> = [];
    const track: AnalyticsClient["track"] = (name, props) => events.push({ name, props });
    const api = wrapCatalogueClient(failingCatalogue("API 500: /products?cityId=moscow"), track);

    await expect(api.products("cityId=moscow")).rejects.toThrow("API 500: /products?cityId=moscow");
    expect(events).toEqual([{ name: "api_error", props: { endpoint: "/products", status: 500 } }]);
  });

  it("preserves a 404 status", async () => {
    const events: Array<{ name: string; props: Record<string, unknown> | undefined }> = [];
    const track: AnalyticsClient["track"] = (name, props) => events.push({ name, props });
    const api = wrapCatalogueClient(failingCatalogue("API 404: /products/missing"), track);

    await expect(api.product("missing")).rejects.toThrow("API 404: /products/missing");
    expect(events).toEqual([{ name: "api_error", props: { endpoint: "/products/missing", status: 404 } }]);
  });

  it("does not recurse when the separate events transport fails", async () => {
    const events: Array<{ name: string; props: Record<string, unknown> | undefined }> = [];
    const track: AnalyticsClient["track"] = (name, props) => events.push({ name, props });
    const api = wrapCatalogueClient(failingCatalogue("API 500: /products"), track);
    const eventsTransport = {
      async send() {
        throw new Error("API 500: /v1/events");
      },
    };

    await expect(eventsTransport.send()).rejects.toThrow("API 500: /v1/events");
    expect("events" in api).toBe(false);
    expect(events).toEqual([]);
  });
});
