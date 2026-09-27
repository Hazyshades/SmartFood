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

  it("applies the retailer predicate to the offer relation and the price subquery", async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const count = vi.fn().mockResolvedValue(7);
    const queryRaw = vi.fn().mockResolvedValue([{ id: "p1" }]);
    const service = new ProductsService(
      { product: { findMany, count }, $queryRaw: queryRaw } as never,
      { fetchByBarcode: async () => null } as never,
    );
    const base = {
      cityId: "moscow",
      excludeFlags: [],
      includeFlags: [],
      page: 1,
      pageSize: 10,
    };

    await service.list({ ...base, retailers: ["pyaterochka"], sort: "name_asc" } as never);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          offers: expect.objectContaining({
            where: { cityId: "moscow", retailerCode: { in: ["pyaterochka"] } },
          }),
        }),
      }),
    );

    findMany.mockClear();
    findMany.mockResolvedValueOnce([{ id: "p1" }]);
    await service.list({ ...base, retailers: ["pyaterochka"], sort: "price_asc" } as never);

    const [, ...bound] = queryRaw.mock.calls[0] as [TemplateStringsArray, ...unknown[]];
    // Prisma flattens the nested fragment internally, so inspect the fragment
    // itself: it must carry the predicate and bind the value, never inline it.
    const fragments = bound.filter(
      (value): value is { text: string; values: unknown[] } =>
        typeof value === "object" && value !== null && "text" in value && "values" in value,
    );
    const predicate = fragments.find((fragment) => fragment.text.includes('"retailerCode" IN'));
    expect(predicate).toBeDefined();
    expect(predicate?.text).not.toContain("pyaterochka");
    expect(predicate?.values).toEqual(["pyaterochka"]);
  });

  it("omits the retailer predicate when no retailer is selected", async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const count = vi.fn().mockResolvedValue(7);
    const queryRaw = vi.fn().mockResolvedValue([{ id: "p1" }]);
    const service = new ProductsService(
      { product: { findMany, count }, $queryRaw: queryRaw } as never,
      { fetchByBarcode: async () => null } as never,
    );
    const base = {
      cityId: "moscow",
      excludeFlags: [],
      includeFlags: [],
      page: 1,
      pageSize: 10,
    };

    findMany.mockResolvedValueOnce([{ id: "p1" }]);
    await service.list({ ...base, retailers: [], sort: "price_asc" } as never);

    const [, ...bound] = queryRaw.mock.calls[0] as [TemplateStringsArray, ...unknown[]];
    expect(
      bound.some(
        (value) =>
          typeof value === "object" && value !== null && "text" in value
          && String((value as { text: string }).text).includes('"retailerCode" IN'),
      ),
    ).toBe(false);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          offers: expect.objectContaining({ where: { cityId: "moscow" } }),
        }),
      }),
    );
  });

  it("runs the search id query once and orders it deterministically", async () => {
    const card = (id: string) => ({
      id,
      name: id,
      brand: null,
      packageText: null,
      imageUrls: [],
      offers: [],
      flags: [],
      nutrition: null,
      ingredients: null,
      sourceLinks: [],
    });
    const findMany = vi
      .fn()
      .mockResolvedValueOnce([{ id: "a" }, { id: "b" }])
      .mockResolvedValue([card("a"), card("b")]);
    const queryRaw = vi.fn().mockResolvedValue([{ id: "a" }, { id: "b" }]);
    const service = new ProductsService(
      { product: { findMany, count: vi.fn().mockResolvedValue(2) }, $queryRaw: queryRaw } as never,
      { fetchByBarcode: async () => null } as never,
    );
    const result = await service.list({
      cityId: "moscow",
      q: "молоко",
      retailers: [],
      excludeFlags: [],
      includeFlags: [],
      sort: "relevance",
      page: 1,
      pageSize: 10,
    } as never);

    expect(queryRaw).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(queryRaw.mock.calls[0])).toContain("ORDER BY ts_rank");
    expect(result.items).toHaveLength(2);
  });
});
