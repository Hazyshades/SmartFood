import { describe, expect, it } from "vitest";
import { buildProductQuery } from "@smartfood/shared";
import { createSnapshotCatalogueApi } from "./snapshot-client.js";
import type { CatalogueSnapshot } from "./snapshot-client.js";

function offer(retailerCode: string, priceValue: number | null) {
  return {
    retailerCode,
    retailerName: retailerCode,
    cityId: "moscow",
    priceValue,
    priceCurrency: "RUB",
    availability: "in_stock",
    sourceUrl: null,
    observedAt: "2026-09-01T00:00:00.000Z",
    freshness: "fresh" as const,
  };
}

const snapshot: CatalogueSnapshot = {
  cityId: "moscow",
  cityName: "Москва",
  generatedAt: "2026-09-27T00:00:00.000Z",
  retailers: [
    { code: "kuper", name: "Kuper" },
    { code: "pyaterochka", name: "Пятёрочка" },
    { code: "dixy", name: "Дикси" },
  ],
  products: [
    {
      id: "p-fish",
      name: "Минтай замороженный",
      brand: null,
      packageText: "600 г",
      imageUrl: null,
      nutrition: { proteinPer100g: 15.7, fatPer100g: 0.5, carbsPer100g: 0, kcalPer100g: 78, confidence: "confirmed" },
      flags: [{ key: "contains_added_sugar", label: "Добавленный сахар", value: false, confidence: "confirmed", matchedTerms: [], reason: "В составе не найдено" }],
      ingredientsText: "Рыба, соль",
      searchText: "минтай замороженный рыба",
      offers: [offer("kuper", 419), offer("pyaterochka", 399)],
    },
    {
      id: "p-cheese",
      name: "Сыр творожный",
      brand: null,
      packageText: "400 г",
      imageUrl: null,
      nutrition: { proteinPer100g: 8, fatPer100g: 17, carbsPer100g: 3, kcalPer100g: 190, confidence: "likely" },
      flags: [{ key: "contains_added_sugar", label: "Добавленный сахар", value: true, confidence: "confirmed", matchedTerms: ["сахар"], reason: "Найдено в составе: сахар" }],
      ingredientsText: null,
      searchText: "сыр творожный молочное",
      offers: [offer("kuper", 250)],
    },
  ],
};

const api = createSnapshotCatalogueApi(async () => snapshot);

describe("createSnapshotCatalogueApi", () => {
  it("returns every product when no filters are applied", async () => {
    const result = await api.products(buildProductQuery({ cityId: "moscow", pageSize: 30 }));
    expect(result.total).toBe(2);
  });

  it("scopes the shown offer to the selected retailer", async () => {
    const result = await api.products(
      buildProductQuery({ cityId: "moscow", retailers: ["pyaterochka"], pageSize: 30 }),
    );
    const fish = result.items.find((item) => item.id === "p-fish");
    const cheese = result.items.find((item) => item.id === "p-cheese");
    expect(fish?.bestOffer?.retailerCode).toBe("pyaterochka");
    expect(fish?.bestOffer?.priceValue).toBe(399);
    // The cheese has no Pyaterochka offer, so it must not qualify at all.
    expect(cheese).toBeUndefined();
  });

  it("sorts by the cheapest selected retailer rather than the global cheapest", async () => {
    const scoped = await api.products(
      buildProductQuery({ cityId: "moscow", retailers: ["kuper"], sort: "price_asc", pageSize: 30 }),
    );
    expect(scoped.items.map((item) => item.id)).toEqual(["p-cheese", "p-fish"]);
  });

  it("matches the search term against name and search text", async () => {
    const result = await api.products(buildProductQuery({ cityId: "moscow", q: "рыба", pageSize: 30 }));
    expect(result.total).toBe(1);
    expect(result.items[0].id).toBe("p-fish");
  });

  it("excludes only products whose flag is positively true", async () => {
    const result = await api.products(
      buildProductQuery({ cityId: "moscow", excludeFlags: ["contains_added_sugar"], pageSize: 30 }),
    );
    expect(result.items.map((item) => item.id)).toEqual(["p-fish"]);
  });

  it("ignores a flag that is present but not trusted", async () => {
    const untrusted: CatalogueSnapshot = {
      ...snapshot,
      products: [
        {
          ...snapshot.products[1],
          flags: [{ key: "contains_added_sugar", label: "Добавленный сахар", value: true, confidence: "unknown", matchedTerms: ["сахар"], reason: "Низкая уверенность" }],
        },
      ],
    };
    const strict = createSnapshotCatalogueApi(async () => untrusted);
    const result = await strict.products(
      buildProductQuery({ cityId: "moscow", excludeFlags: ["contains_added_sugar"], pageSize: 30 }),
    );
    expect(result.total).toBe(1);
  });

  it("paginates deterministically", async () => {
    const query = buildProductQuery({ cityId: "moscow", sort: "name_asc", pageSize: 1 });
    const first = await api.products(query);
    const second = await api.products(query);
    expect(first.items).toEqual(second.items);
    expect(first.total).toBe(2);
    expect(first.items).toHaveLength(1);
  });

  it("marks a snapshot retailer without offers as unavailable instead of hiding it", async () => {
    const retailers = await api.retailers("moscow");
    expect(retailers.map((r) => r.code).sort()).toEqual(["dixy", "kuper", "pyaterochka"]);
    expect(retailers.find((r) => r.code === "dixy")?.hasData).toBe(false);
    expect(retailers.find((r) => r.code === "kuper")?.hasData).toBe(true);
  });

  it("serves the same diet presets and ingredient flags as the API", async () => {
    const filters = await api.filters();
    expect(filters.presets.map((preset) => preset.slug)).toContain("no-added-sugar");
    expect(filters.flags).toContainEqual({ key: "contains_palm_oil", label: "Пальмовое масло" });
  });

  it("returns the composition and flag reasons the detail drawer renders", async () => {
    const detail = await api.product("p-fish");
    expect(detail.ingredientsText).toBe("Рыба, соль");
    expect(detail.flags?.[0]?.reason).toBe("В составе не найдено");
  });

  it("reports a missing composition as null rather than an empty string", async () => {
    const detail = await api.product("p-cheese");
    expect(detail.ingredientsText).toBeNull();
  });

  it("raises a 404-shaped error for an unknown product", async () => {
    await expect(api.product("nope")).rejects.toThrow("404");
  });

  it("rejects a query it cannot parse instead of returning everything", async () => {
    await expect(api.products("pageSize=0&page=0")).rejects.toThrow("Invalid catalogue query");
  });
});
