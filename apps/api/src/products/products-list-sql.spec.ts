import { describe, expect, it, vi } from "vitest";
import { ProductsService } from "./products.service.js";

describe("ProductsService SQL pagination", () => {
  it("uses count + ordered findMany skip/take instead of in-memory slice", async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const count = vi.fn().mockResolvedValue(100);
    const prisma = {
      product: {
        findMany,
        count,
      },
      $queryRaw: vi.fn(),
    };
    const service = new ProductsService(prisma as never, { fetchByBarcode: async () => null } as never);
    const result = await service.list({
      cityId: "moscow",
      retailers: [],
      excludeFlags: [],
      includeFlags: [],
      sort: "name_asc",
      page: 2,
      pageSize: 10,
    } as never);

    expect(count).toHaveBeenCalledTimes(1);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 10,
        take: 10,
        orderBy: [{ name: "asc" }],
      }),
    );
    expect(result.total).toBe(100);
    expect(result.page).toBe(2);
    expect(result.pageSize).toBe(10);
  });

  it("orders price_asc via SQL min offer price over filtered ids", async () => {
    const findMany = vi
      .fn()
      .mockResolvedValueOnce([{ id: "p2" }, { id: "p1" }])
      .mockResolvedValueOnce([]);
    const count = vi.fn().mockResolvedValue(2);
    const queryRaw = vi.fn().mockResolvedValue([{ id: "p1" }]);
    const service = new ProductsService({ product: { findMany, count }, $queryRaw: queryRaw } as never, { fetchByBarcode: async () => null } as never);
    const result = await service.list({
      cityId: "moscow",
      retailers: [],
      excludeFlags: [],
      includeFlags: [],
      sort: "price_asc",
      page: 1,
      pageSize: 10,
    } as never);
    expect(queryRaw).toHaveBeenCalled();
    expect(result.total).toBe(2);
  });

  it("orders by nutrition protein for protein_desc", async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const count = vi.fn().mockResolvedValue(3);
    const service = new ProductsService({ product: { findMany, count }, $queryRaw: vi.fn() } as never, { fetchByBarcode: async () => null } as never);
    await service.list({
      cityId: "moscow",
      retailers: [],
      excludeFlags: [],
      includeFlags: [],
      sort: "protein_desc",
      page: 1,
      pageSize: 30,
    } as never);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [{ nutrition: { proteinPer100g: "desc" } }, { name: "asc" }],
      }),
    );
  });
});
