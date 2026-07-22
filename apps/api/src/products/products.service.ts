import { Inject, Injectable } from "@nestjs/common";
import { Prisma, type Product, type ProductOffer, type IngredientFlag, type IngredientText, type NutritionFact, type ProductSourceLink } from "@prisma/client";
import type {
  ConfidenceState,
  IngredientFlagDto,
  IngredientFlagKey,
  ProductCardDto,
  ProductDetailDto,
  ProductOfferDto,
  RetailerCode,
} from "@smartfood/shared";
import { DEFAULT_OFFER_FRESHNESS_MAX_AGE_HOURS, flagLabels, resolveOfferFreshness } from "@smartfood/shared";
import { PrismaService } from "../prisma/prisma.service.js";
import type { parseProductsQuery } from "./query.js";

type ParsedProductsQuery = ReturnType<typeof parseProductsQuery>;

type ProductWithRelations = Product & {
  offers: ProductOffer[];
  flags: IngredientFlag[];
  nutrition: NutritionFact | null;
  ingredients: IngredientText | null;
  sourceLinks: ProductSourceLink[];
};

const trustedConfidence = ["confirmed", "likely"];

@Injectable()
export class ProductsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(query: ParsedProductsQuery): Promise<{ items: ProductCardDto[]; page: number; pageSize: number; total: number }> {
    const where = this.buildWhere(query);
    if (query.q) {
      const ids = await this.searchProductIds(query.q);
      if (!ids.length) {
        return { items: [], page: query.page, pageSize: query.pageSize, total: 0 };
      }
      const and = Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : [];
      where.AND = [...and, { id: { in: ids } }];
    }
    const products = await this.prisma.product.findMany({
      where,
      include: this.includeForCity(query.cityId),
    });

    const sorted = this.sortProducts(products, query.sort);
    const total = sorted.length;
    const start = (query.page - 1) * query.pageSize;
    const pageItems = sorted.slice(start, start + query.pageSize);

    return {
      items: pageItems.map((product) => this.toCard(product, query.cityId)),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  async findById(id: string): Promise<ProductDetailDto | null> {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: this.includeAll(),
    });
    return product ? this.toDetail(product) : null;
  }

  async findByBarcode(barcode: string): Promise<ProductDetailDto | null> {
    const product = await this.prisma.product.findUnique({
      where: { barcode },
      include: this.includeAll(),
    });
    return product ? this.toDetail(product) : null;
  }

  private buildWhere(query: ParsedProductsQuery): Prisma.ProductWhereInput {
    const and: Prisma.ProductWhereInput[] = [
      {
        offers: {
          some: {
            cityId: query.cityId,
            ...(query.retailers.length ? { retailerCode: { in: query.retailers } } : {}),
          },
        },
      },
    ];

    for (const flagKey of query.excludeFlags) {
      and.push(this.flagMustBeFalse(flagKey));
    }

    for (const flagKey of query.includeFlags) {
      and.push(this.flagMustBeTrue(flagKey));
    }

    if (query.minProteinPer100g !== undefined) {
      and.push({
        nutrition: {
          is: {
            proteinPer100g: { gte: new Prisma.Decimal(query.minProteinPer100g) },
            confidence: { in: trustedConfidence },
          },
        },
      });
    }

    if (query.maxCarbsPer100g !== undefined) {
      and.push({
        nutrition: {
          is: {
            carbsPer100g: { lte: new Prisma.Decimal(query.maxCarbsPer100g) },
            confidence: { in: trustedConfidence },
          },
        },
      });
    }

    return { AND: and };
  }

  private flagMustBeFalse(flagKey: IngredientFlagKey): Prisma.ProductWhereInput {
    return {
      flags: {
        some: {
          flagKey,
          value: false,
          confidence: { in: trustedConfidence },
        },
      },
    };
  }

  private flagMustBeTrue(flagKey: IngredientFlagKey): Prisma.ProductWhereInput {
    return {
      flags: {
        some: {
          flagKey,
          value: true,
          confidence: { in: trustedConfidence },
        },
      },
    };
  }

  private async searchProductIds(q: string): Promise<string[]> {
    const likeQuery = `%${q.replace(/[%_]/g, "\\$&")}%`;
    const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT "id"
      FROM "Product"
      WHERE to_tsvector('russian', COALESCE("searchText", '')) @@ plainto_tsquery('russian', ${q})
         OR "searchText" ILIKE ${likeQuery}
    `;
    return rows.map((row) => row.id);
  }

  private includeForCity(cityId: string) {
    return {
      offers: { where: { cityId }, orderBy: { priceValue: "asc" as const } },
      flags: true,
      nutrition: true,
      ingredients: true,
      sourceLinks: true,
    };
  }

  private includeAll() {
    return {
      offers: { orderBy: { priceValue: "asc" as const } },
      flags: true,
      nutrition: true,
      ingredients: true,
      sourceLinks: true,
    };
  }

  private sortProducts(products: ProductWithRelations[], sort: ParsedProductsQuery["sort"]): ProductWithRelations[] {
    const copy = [...products];
    if (sort === "protein_desc") {
      return copy.sort((a, b) => toNumber(b.nutrition?.proteinPer100g) - toNumber(a.nutrition?.proteinPer100g));
    }
    if (sort === "price_asc") {
      return copy.sort((a, b) => bestPrice(a.offers) - bestPrice(b.offers));
    }
    if (sort === "name_asc") {
      return copy.sort((a, b) => a.name.localeCompare(b.name, "ru"));
    }
    return copy;
  }

  private toCard(product: ProductWithRelations, cityId?: string): ProductCardDto {
    const offers = cityId ? product.offers.filter((offer) => offer.cityId === cityId) : product.offers;
    return {
      id: product.id,
      name: product.name,
      brand: product.brand,
      packageText: product.packageText,
      imageUrl: readImageUrls(product.imageUrls)[0] ?? null,
      nutrition: product.nutrition
        ? {
            proteinPer100g: toNullableNumber(product.nutrition.proteinPer100g),
            fatPer100g: toNullableNumber(product.nutrition.fatPer100g),
            carbsPer100g: toNullableNumber(product.nutrition.carbsPer100g),
            kcalPer100g: toNullableNumber(product.nutrition.kcalPer100g),
            confidence: product.nutrition.confidence as ConfidenceState,
          }
        : null,
      flags: product.flags.map(toFlagDto),
      bestOffer: offers.map(toOfferDto).sort((a, b) => (a.priceValue ?? Number.POSITIVE_INFINITY) - (b.priceValue ?? Number.POSITIVE_INFINITY))[0] ?? null,
    };
  }

  private toDetail(product: ProductWithRelations): ProductDetailDto {
    return {
      ...this.toCard(product),
      barcode: product.barcode,
      ingredientsText: product.ingredients?.rawText ?? null,
      offers: product.offers.map(toOfferDto),
      sourceUrls: [...new Set(product.sourceLinks.map((link) => link.sourceUrl).filter((x): x is string => Boolean(x)))],
    };
  }
}

function toFlagDto(flag: IngredientFlag): IngredientFlagDto {
  return {
    key: flag.flagKey as IngredientFlagKey,
    label: flagLabels[flag.flagKey as IngredientFlagKey] ?? flag.flagKey,
    value: flag.value,
    confidence: flag.confidence as ConfidenceState,
    matchedTerms: Array.isArray(flag.matchedTerms) ? flag.matchedTerms.filter((x): x is string => typeof x === "string") : [],
    reason: flag.reason,
  };
}

function toOfferDto(offer: ProductOffer): ProductOfferDto {
  return {
    retailerCode: offer.retailerCode as RetailerCode,
    retailerName: offer.retailerName,
    cityId: offer.cityId,
    priceValue: toNullableNumber(offer.priceValue),
    priceCurrency: offer.priceCurrency,
    availability: offer.availability,
    sourceUrl: offer.sourceUrl,
    observedAt: offer.observedAt.toISOString(),
    freshness: resolveOfferFreshness(offer.observedAt, { maxAgeHours: offerFreshnessMaxAgeHours() }),
  };
}

function offerFreshnessMaxAgeHours(): number {
  const raw = process.env.OFFER_FRESHNESS_MAX_AGE_HOURS;
  if (!raw) {
    return DEFAULT_OFFER_FRESHNESS_MAX_AGE_HOURS;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : DEFAULT_OFFER_FRESHNESS_MAX_AGE_HOURS;
}

function readImageUrls(value: Prisma.JsonValue): string[] {
  return Array.isArray(value) ? value.filter((x): x is string => typeof x === "string") : [];
}

function toNullableNumber(value: Prisma.Decimal | null | undefined): number | null {
  return value === null || value === undefined ? null : value.toNumber();
}

function toNumber(value: Prisma.Decimal | null | undefined): number {
  return toNullableNumber(value) ?? Number.NEGATIVE_INFINITY;
}

function bestPrice(offers: ProductOffer[]): number {
  const prices = offers.map((offer) => toNullableNumber(offer.priceValue)).filter((x): x is number => x !== null);
  return prices.length ? Math.min(...prices) : Number.POSITIVE_INFINITY;
}
