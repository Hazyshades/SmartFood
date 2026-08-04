import { describe, expect, it, vi } from "vitest";
import type { MobileCatalogueApi } from "../api/client.js";
import { wrapCatalogueClient } from "./wrap-catalogue-client.js";

function createFailingClient(message: string): MobileCatalogueApi {
  const fail = async () => Promise.reject(new Error(message));
  return {
    cities: fail,
    filters: fail,
    retailers: fail,
    products: fail,
    product: fail,
    barcodeLookup: fail,
  };
}

describe("wrapCatalogueClient", () => {
  it("tracks one parsed API error before preserving the products rejection", async () => {
    const track = vi.fn();
    const client = wrapCatalogueClient({ client: createFailingClient("API 500: /products?cityId=moscow"), track });

    await expect(client.products("cityId=moscow")).rejects.toThrow("API 500");
    expect(track).toHaveBeenCalledOnce();
    expect(track).toHaveBeenCalledWith("api_error", { endpoint: "/products", status: 500 });
  });

  it("uses status zero when an error does not carry an HTTP status", async () => {
    const track = vi.fn();
    const client = wrapCatalogueClient({ client: createFailingClient("offline"), track });

    await expect(client.cities()).rejects.toThrow("offline");
    expect(track).toHaveBeenCalledWith("api_error", { endpoint: "/cities", status: 0 });
  });
});
