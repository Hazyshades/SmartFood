import { describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service.js";
import type { OpenFoodFactsClient } from "../external/open-food-facts.client.js";
import type { ExternalProductDto } from "@smartfood/shared";
import { ProductsService } from "./products.service.js";

interface FakeProduct {
  id: string;
  canonicalKey: string;
  barcode: string | null;
  barcodeConfidence: string;
  barcodeSource: string | null;
  name: string;
  brand: string | null;
  packageText: string | null;
  imageUrls: string[];
  searchText: string;
  createdAt: Date;
  updatedAt: Date;
  offers: Array<{
    productId: string;
    cityId: string;
    retailerCode: string;
    retailerName: string;
    priceValue: null;
    priceCurrency: string;
    availability: string;
    sourceUrl: string | null;
    observedAt: Date;
  }>;
  flags: never[];
  nutrition: null;
  ingredients: null;
  sourceLinks: never[];
}

function makeProduct(overrides: Partial<FakeProduct> = {}): FakeProduct {
  return {
    id: "p1",
    canonicalKey: "barcode:4600000000001",
    barcode: "4600000000001",
    barcodeConfidence: "confirmed",
    barcodeSource: "retailer",
    name: "Молоко 3,2%",
    brand: "Простоквашино",
    packageText: "950 мл",
    imageUrls: [],
    searchText: "Молоко Простоквашино",
    createdAt: new Date("2026-08-01T00:00:00Z"),
    updatedAt: new Date("2026-08-01T00:00:00Z"),
    offers: [
      {
        productId: "p1",
        cityId: "moscow",
        retailerCode: "pyaterochka",
        retailerName: "Пятёрочка",
        priceValue: null,
        priceCurrency: "RUB",
        availability: "available",
        sourceUrl: null,
        observedAt: new Date(),
      },
    ],
    flags: [],
    nutrition: null,
    ingredients: null,
    sourceLinks: [],
    ...overrides,
  };
}

function makeService(options: {
  product?: FakeProduct | null;
  external?: ExternalProductDto | null;
}): { service: ProductsService; fetchByBarcode: ReturnType<typeof vi.fn> } {
  const findUnique = vi.fn(async () => options.product ?? null);
  const prisma = {
    product: { findUnique },
  } as unknown as PrismaService;
  const fetchByBarcode = vi.fn(async () => options.external ?? null);
  const off = { fetchByBarcode } as unknown as OpenFoodFactsClient;
  return { service: new ProductsService(prisma, off), fetchByBarcode };
}

describe("ProductsService.lookupBarcode", () => {
  it("returns invalid-barcode for non-numeric input without touching DB or OFF", async () => {
    const { service, fetchByBarcode } = makeService({});
    const result = await service.lookupBarcode("ABC-123", "moscow");
    expect(result.match).toBe("none");
    expect(result.reason).toBe("invalid-barcode");
    expect(result.normalizedBarcode).toBeNull();
    expect(result.confidence).toBe("unknown");
    expect(fetchByBarcode).not.toHaveBeenCalled();
  });

  it("returns match=local with confirmed confidence when product exists", async () => {
    const { service, fetchByBarcode } = makeService({ product: makeProduct() });
    const result = await service.lookupBarcode("4600000000001", "moscow");
    expect(result.match).toBe("local");
    expect(result.confidence).toBe("confirmed");
    expect(result.product?.id).toBe("p1");
    expect(result.externalProduct).toBeNull();
    expect(fetchByBarcode).not.toHaveBeenCalled();
  });

  it("returns match=local with likely confidence when enrichment set it", async () => {
    const { service } = makeService({
      product: makeProduct({ barcodeConfidence: "likely", barcodeSource: "openfoodfacts" }),
    });
    const result = await service.lookupBarcode("4600000000001", "moscow");
    expect(result.match).toBe("local");
    expect(result.confidence).toBe("likely");
  });

  it("returns match=none with reason=conflict and never falls back to OFF", async () => {
    const { service, fetchByBarcode } = makeService({
      product: makeProduct({ barcodeConfidence: "conflict" }),
    });
    const result = await service.lookupBarcode("4600000000001", "moscow");
    expect(result.match).toBe("none");
    expect(result.reason).toBe("conflict");
    expect(result.confidence).toBe("conflict");
    expect(result.product).toBeNull();
    expect(fetchByBarcode).not.toHaveBeenCalled();
  });

  it("falls back to OFF when local misses, capped at confidence=likely", async () => {
    const external: ExternalProductDto = {
      source: "openfoodfacts",
      barcode: "4600000000001",
      name: "Молоко OFF",
      brand: "OFF Brand",
      imageUrl: null,
      ingredientsText: null,
      nutrition: null,
      sourceUrl: "https://world.openfoodfacts.org/product/4600000000001",
    };
    const { service } = makeService({ external });
    const result = await service.lookupBarcode("4600000000001", "moscow");
    expect(result.match).toBe("external");
    expect(result.confidence).toBe("likely");
    expect(result.freshness).toBe("unknown");
    expect(result.product).toBeNull();
    expect(result.externalProduct?.name).toBe("Молоко OFF");
  });

  it("returns not-found when both local and OFF miss", async () => {
    const { service } = makeService({});
    const result = await service.lookupBarcode("4600000000001", "moscow");
    expect(result.match).toBe("none");
    expect(result.reason).toBe("not-found");
    expect(result.confidence).toBe("unknown");
  });

  it("normalizes whitespace and dashes before lookup", async () => {
    const { service } = makeService({ product: makeProduct() });
    const result = await service.lookupBarcode("  4600-0000-000-01 ", "moscow");
    expect(result.normalizedBarcode).toBe("4600000000001");
    expect(result.match).toBe("local");
  });
});
