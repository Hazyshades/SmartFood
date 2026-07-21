import { describe, expect, it, vi } from "vitest";
import { createApiTransport, type FetchLike } from "../transport.js";

describe("createApiTransport", () => {
  it("GETs JSON from the normalized base URL", async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ id: "moscow" }),
    }));

    const api = createApiTransport({
      baseUrl: "http://127.0.0.1:3100/",
      fetchImpl: fetchImpl as FetchLike,
    });

    await expect(api.getJson<{ id: string }>("/cities")).resolves.toEqual({ id: "moscow" });
    expect(fetchImpl).toHaveBeenCalledWith("http://127.0.0.1:3100/cities");
  });

  it("fails clearly on non-OK responses", async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: false,
      status: 404,
      json: async () => ({ message: "missing" }),
    }));
    const api = createApiTransport({
      baseUrl: "http://127.0.0.1:3100",
      fetchImpl: fetchImpl as FetchLike,
    });

    await expect(api.getJson("/products/by-barcode/0000000000000")).rejects.toThrow(
      "API 404: /products/by-barcode/0000000000000",
    );
  });
});
