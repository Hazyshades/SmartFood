import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NormalizedProductInput } from "@smartfood/ingest";
import { ingestCatalog } from "./catalog-writer.js";

type OfferKey = string;

function offerKey(productId: string, cityId: string, retailerCode: string): OfferKey {
  return `${productId}::${cityId}::${retailerCode}`;
}

function createFakePrisma() {
  const state = {
    runs: new Map<string, any>(),
    productsByCanonical: new Map<string, any>(),
    productsById: new Map<string, any>(),
    sourceLinks: new Map<string, any>(),
    snapshots: [] as any[],
    offers: new Map<OfferKey, any>(),
    observations: [] as any[],
    nutrition: new Map<string, any>(),
    ingredients: new Map<string, any>(),
    flags: new Map<string, any[]>(),
    ids: 0,
  };

  const nextId = (prefix: string) => `${prefix}_${++state.ids}`;

  const prisma = {
    ingestionRun: {
      create: vi.fn(async ({ data }: any) => {
        const id = nextId("run");
        const run = { id, ...data, finishedAt: null, productsUpserted: 0, offersUpserted: 0, snapshotsCreated: 0, errorMessage: null };
        state.runs.set(id, run);
        return run;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const run = { ...state.runs.get(where.id), ...data };
        state.runs.set(where.id, run);
        return run;
      }),
    },
    product: {
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const existing = state.productsByCanonical.get(where.canonicalKey);
        if (existing) {
          const next = { ...existing, ...update };
          state.productsByCanonical.set(where.canonicalKey, next);
          state.productsById.set(next.id, next);
          return next;
        }
        const created = { id: nextId("product"), ...create };
        state.productsByCanonical.set(where.canonicalKey, created);
        state.productsById.set(created.id, created);
        return created;
      }),
    },
    productSourceLink: {
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const key = `${where.retailerCode_sourceProductId.retailerCode}::${where.retailerCode_sourceProductId.sourceProductId}`;
        const existing = state.sourceLinks.get(key);
        if (existing) {
          const next = { ...existing, ...update };
          state.sourceLinks.set(key, next);
          return next;
        }
        const created = { id: nextId("link"), ...create };
        state.sourceLinks.set(key, created);
        return created;
      }),
    },
    rawProductSnapshot: {
      create: vi.fn(async ({ data }: any) => {
        const created = { id: nextId("snap"), ...data };
        state.snapshots.push(created);
        return created;
      }),
      deleteMany: vi.fn(async () => {
        throw new Error("table-wide snapshot delete must not be used");
      }),
    },
    productOffer: {
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const key = offerKey(
          where.productId_cityId_retailerCode.productId,
          where.productId_cityId_retailerCode.cityId,
          where.productId_cityId_retailerCode.retailerCode,
        );
        const existing = state.offers.get(key);
        if (existing) {
          const next = { ...existing, ...update };
          state.offers.set(key, next);
          return next;
        }
        const created = { id: nextId("offer"), ...create };
        state.offers.set(key, created);
        return created;
      }),
      create: vi.fn(async () => {
        throw new Error("offer.create must not be used; upsert required");
      }),
      deleteMany: vi.fn(async () => {
        throw new Error("table-wide offer delete must not be used");
      }),
    },
    offerObservation: {
      create: vi.fn(async ({ data }: any) => {
        const created = { id: nextId("obs"), ...data };
        state.observations.push(created);
        return created;
      }),
      deleteMany: vi.fn(async () => {
        throw new Error("table-wide observation delete must not be used");
      }),
    },
    nutritionFact: {
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const existing = state.nutrition.get(where.productId);
        if (existing) {
          const next = { ...existing, ...update };
          state.nutrition.set(where.productId, next);
          return next;
        }
        const created = { ...create };
        state.nutrition.set(where.productId, created);
        return created;
      }),
    },
    ingredientText: {
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const existing = state.ingredients.get(where.productId);
        if (existing) {
          const next = { ...existing, ...update };
          state.ingredients.set(where.productId, next);
          return next;
        }
        const created = { ...create };
        state.ingredients.set(where.productId, created);
        return created;
      }),
    },
    ingredientFlag: {
      deleteMany: vi.fn(async ({ where }: any) => {
        state.flags.set(where.productId, []);
        return { count: 0 };
      }),
      createMany: vi.fn(async ({ data }: any) => {
        const productId = data[0]?.productId;
        state.flags.set(productId, data);
        return { count: data.length };
      }),
    },
    $transaction: vi.fn(async (fn: (tx: any) => Promise<any>) => fn(prisma)),
  };

  return { prisma: prisma as any, state };
}

function sampleProduct(overrides: Partial<NormalizedProductInput> = {}): NormalizedProductInput {
  const observedAt = new Date("2026-07-21T12:00:00.000Z");
  return {
    canonicalKey: "metro:sku-1",
    source: "korotko",
    retailerCode: "metro",
    sourceProductId: "sku-1",
    sourceUrl: "https://example.test/sku-1",
    barcode: "4600000000001",
    barcodeSource: "retailer",
    barcodeConfidence: "confirmed",
    name: "Test yogurt",
    brand: "TestBrand",
    packageText: "200 г",
    imageUrls: [],
    searchText: "test yogurt",
    ingredientsText: "молоко",
    ingredientsConfidence: "confirmed",
    nutrition: {
      proteinPer100g: 3,
      fatPer100g: 2,
      carbsPer100g: 4,
      kcalPer100g: 50,
      confidence: "confirmed",
      source: "test",
    },
    flags: [
      {
        key: "contains_palm_oil",
        label: "Пальмовое масло",
        value: false,
        confidence: "confirmed",
        matchedTerms: [],
        reason: "not found",
      },
    ],
    offer: {
      retailerCode: "metro",
      retailerName: "METRO",
      cityId: "moscow",
      referenceStoreCode: "metro-default",
      referenceStoreName: "METRO reference",
      priceValue: 99.5,
      priceCurrency: "RUB",
      availability: "available",
      sourceUrl: "https://example.test/sku-1",
      observedAt,
    },
    rawSnapshot: {
      source: "korotko",
      retailerCode: "metro",
      sourceProductId: "sku-1",
      sourceUrl: "https://example.test/sku-1",
      cityId: "moscow",
      referenceStoreCode: "metro-default",
      payload: { id: "sku-1" },
      fetchedAt: observedAt,
    },
    ...overrides,
  };
}

describe("ingestCatalog", () => {
  let fake: ReturnType<typeof createFakePrisma>;

  beforeEach(() => {
    fake = createFakePrisma();
  });

  it("upserts the same current offer and appends snapshots across identical imports", async () => {
    const product = sampleProduct();

    const first = await ingestCatalog(fake.prisma, [product], {
      trigger: "cli",
      dataRoot: "/tmp/data",
      cityId: "moscow",
    });
    const second = await ingestCatalog(
      fake.prisma,
      [
        sampleProduct({
          offer: {
            ...product.offer,
            priceValue: 120,
            observedAt: new Date("2026-07-21T13:00:00.000Z"),
          },
        }),
      ],
      {
        trigger: "cli",
        dataRoot: "/tmp/data",
        cityId: "moscow",
      },
    );

    expect(first.status).toBe("succeeded");
    expect(second.status).toBe("succeeded");
    expect(first.runId).not.toBe(second.runId);
    expect(fake.state.runs.size).toBe(2);
    expect(fake.state.productsByCanonical.size).toBe(1);
    expect(fake.state.offers.size).toBe(1);
    expect(fake.state.snapshots).toHaveLength(2);
    expect(fake.state.observations).toHaveLength(2);
    expect(first.qualityGateStatus).toBe("pass");
    expect(second.qualityGateStatus).toBe("pass");
    expect(fake.state.observations).toHaveLength(2);

    const offer = [...fake.state.offers.values()][0];
    expect(Number(offer.priceValue)).toBe(120);
    expect(offer.ingestionRunId).toBe(second.runId);
    expect(fake.state.snapshots.map((snap) => snap.ingestionRunId)).toEqual([first.runId, second.runId]);
    expect(fake.state.observations.map((row) => Number(row.priceValue))).toEqual([99.5, 120]);
    expect(fake.state.observations.map((row) => row.ingestionRunId)).toEqual([first.runId, second.runId]);
    expect(fake.prisma.rawProductSnapshot.deleteMany).not.toHaveBeenCalled();
    expect(fake.prisma.productOffer.deleteMany).not.toHaveBeenCalled();
    expect(fake.prisma.offerObservation.deleteMany).not.toHaveBeenCalled();
  });

  it("marks the ingestion run failed and keeps provenance when persistence throws", async () => {
    fake.prisma.product.upsert = vi.fn(async () => {
      throw new Error("barcode conflict");
    });

    const result = await ingestCatalog(fake.prisma, [sampleProduct()], {
      trigger: "seed",
      dataRoot: "/tmp/data",
      cityId: "moscow",
    });

    expect(result.status).toBe("failed");
    expect(result.errorMessage).toContain("barcode conflict");
    const run = [...fake.state.runs.values()][0];
    expect(run.status).toBe("failed");
    expect(run.errorMessage).toContain("barcode conflict");
    expect(run.finishedAt).toBeInstanceOf(Date);
  });

  it("wraps each product in a transaction so a mid-sequence failure cannot half-write it", async () => {
    await ingestCatalog(fake.prisma, [sampleProduct(), sampleProduct({ canonicalKey: "metro:sku-2", sourceProductId: "sku-2" })], {
      trigger: "seed",
      dataRoot: "/tmp/data",
      cityId: "moscow",
    });

    expect(fake.prisma.$transaction).toHaveBeenCalledTimes(2);
  });

  it("keeps an enriched barcode and its provenance when a later snapshot has no EAN", async () => {
    const first = await ingestCatalog(fake.prisma, [sampleProduct()], {
      trigger: "seed",
      dataRoot: "/tmp/data",
      cityId: "moscow",
    });
    expect(first.status).toBe("succeeded");

    // Stand in for an Open Food Facts enrichment result.
    const product = [...fake.state.productsByCanonical.values()][0];
    Object.assign(product, {
      barcode: "4600000000099",
      barcodeSource: "openfoodfacts",
      barcodeConfidence: "confirmed",
    });

    await ingestCatalog(fake.prisma, [
      sampleProduct({ barcode: null, barcodeSource: null, barcodeConfidence: "unknown" }),
    ], {
      trigger: "seed",
      dataRoot: "/tmp/data",
      cityId: "moscow",
    });

    const after = [...fake.state.productsByCanonical.values()][0];
    expect(after.barcode).toBe("4600000000099");
    expect(after.barcodeSource).toBe("openfoodfacts");
    expect(after.barcodeConfidence).toBe("confirmed");
  });
});
