import { describe, expect, it, vi } from "vitest";
import { createCatalogueClient, withV1Base, CatalogueResponseValidationError } from "../catalogue-client.js";

describe("createCatalogueClient", () => {
  it("prefixes base URL with /v1", () => {
    expect(withV1Base("http://localhost:3000")).toBe("http://localhost:3000/v1");
    expect(withV1Base("http://localhost:3000/v1")).toBe("http://localhost:3000/v1");
  });

  it("validates products list payloads", async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        items: [],
        page: 1,
        pageSize: 30,
        total: 0,
      }),
    }));
    const client = createCatalogueClient({ baseUrl: "http://localhost:3000", fetchImpl });
    await expect(client.getProducts("cityId=moscow")).resolves.toEqual({
      items: [],
      page: 1,
      pageSize: 30,
      total: 0,
    });
    expect(fetchImpl).toHaveBeenCalledWith("http://localhost:3000/v1/products?cityId=moscow");
  });

  it("rejects invalid payloads", async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ items: "nope" }),
    }));
    const client = createCatalogueClient({ baseUrl: "http://localhost:3000", fetchImpl });
    await expect(client.getProducts("cityId=moscow")).rejects.toBeInstanceOf(CatalogueResponseValidationError);
  });
});
