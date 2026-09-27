import { Inject, Injectable } from "@nestjs/common";
import { Prisma, type Product, type ProductOffer, type IngredientFlag, type IngredientText, type NutritionFact, type ProductSourceLink } from "@prisma/client";
import type {
  BarcodeLookupDto,
  ConfidenceState,
  ExternalProductDto,
  FreshnessState,
  IngredientFlagDto,
  IngredientFlagKey,
  ProductCardDto,
  ProductDetailDto,
  ProductOfferDto,
  RetailerCode,
} from "@smartfood/shared";
import {
  DEFAULT_OFFER_FRESHNESS_MAX_AGE_HOURS,
  flagLabels,
  normalizeBarcode,
  resolveOfferFreshness,
} from "@smartfood/shared";
import { PrismaService } from "../prisma/prisma.service.js";
import { OpenFoodFactsClient } from "../external/open-food-facts.client.js";
import type { ParsedProductsQuery } from "./query.js";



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
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(OpenFoodFactsClient) private readonly openFoodFacts: OpenFoodFactsClient,
  ) {}

  async list(query: ParsedProductsQuery): Promise<{ items: ProductCardDto[]; page: number; pageSize: number; total: number }> {
    const where = this.buildWhere(query);
    const searchIds = query.q ? await this.searchProductIds(query.q) : null;
    if (searchIds && searchIds.length === 0) {
      return { items: [], page: query.page, pageSize: query.pageSize, total: 0 };
    }
    if (searchIds) {
      const and = Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : [];
      where.AND = [...and, { id: { in: searchIds } }];
    }

    const skip = (query.page - 1) * query.pageSize;
    const total = await this.prisma.product.count({ where });
    if (total === 0) {
      return { items: [], page: query.page, pageSize: query.pageSize, total: 0 };
    }

    if (query.sort === "relevance" && searchIds) {
      const matched = await this.prisma.product.findMany({ where, select: { id: true } });
      const matchedSet = new Set(matched.map((row) => row.id));
      const orderedIds = searchIds.filter((id) => matchedSet.has(id));
      const pageIds = orderedIds.slice(skip, skip + query.pageSize);
      return {
        items: await this.loadCardsByIds(pageIds, query.cityId, query.retailers),
        page: query.page,
        pageSize: query.pageSize,
        total: orderedIds.length,
      };
    }

    if (query.sort === "price_asc") {
      const matched = await this.prisma.product.findMany({ where, select: { id: true } });
      const matchedIds = matched.map((row) => row.id);
      if (!matchedIds.length) {
        return { items: [], page: query.page, pageSize: query.pageSize, total: 0 };
      }
      const pageIds = await this.orderIdsByMinOfferPrice(matchedIds, query.cityId, query.retailers, skip, query.pageSize);
      return {
        items: await this.loadCardsByIds(pageIds, query.cityId, query.retailers),
        page: query.page,
        pageSize: query.pageSize,
        total,
      };
    }

    const products = await this.prisma.product.findMany({
      where,
      include: this.includeForCity(query.cityId, query.retailers),
      orderBy: this.buildOrderBy(query),
      skip,
      take: query.pageSize,
    });

    return {
      items: products.map((product) => this.toCard(product, query.cityId)),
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


  /**
   * Source-aware barcode lookup: normalize → local → conflict guard → OFF fallback.
   * Never throws for "not found" — always returns a `BarcodeLookupDto` describing
   * why the search ended, so the client renders explicit provenance.
   */
  async lookupBarcode(rawBarcode: string, cityId: string): Promise<BarcodeLookupDto> {
    const normalized = normalizeBarcode(rawBarcode);
    if (normalized === null) {
      return {
        barcode: rawBarcode,
        normalizedBarcode: null,
        match: "none",
        confidence: "unknown",
        freshness: "unknown",
        reason: "invalid-barcode",
        product: null,
        externalProduct: null,
      };
    }

    const local = await this.prisma.product.findUnique({
      where: { barcode: normalized },
      include: this.includeAll(),
    });

    if (local && local.barcodeConfidence === "conflict") {
      return {
        barcode: rawBarcode,
        normalizedBarcode: normalized,
        match: "none",
        confidence: "conflict",
        freshness: "unknown",
        reason: "conflict",
        product: null,
        externalProduct: null,
      };
    }

    if (local) {
      const detail = this.toDetail(local);
      const cityOffers = detail.offers.filter((offer) => offer.cityId === cityId);
      const bestOfferFreshness = pickBestOfferFreshness(cityOffers);
      return {
        barcode: rawBarcode,
        normalizedBarcode: normalized,
        match: "local",
        confidence: (local.barcodeConfidence as ConfidenceState) ?? "unknown",
        freshness: bestOfferFreshness,
        reason: null,
        product: detail,
        externalProduct: null,
      };
    }

    const external = await this.openFoodFacts.fetchByBarcode(normalized);
    if (external) {
      return {
        barcode: rawBarcode,
        normalizedBarcode: normalized,
        match: "external",
        // We never let external results claim more than "likely" — the OFF
        // volunteer data quality is highly variable.
        confidence: "likely",
        freshness: "unknown",
        reason: null,
        product: null,
        externalProduct: withExternalBarcode(external, normalized),
      };
    }

    return {
      barcode: rawBarcode,
      normalizedBarcode: normalized,
      match: "none",
      confidence: "unknown",
      freshness: "unknown",
      reason: "not-found",
      product: null,
      externalProduct: null,
    };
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
    // A total order is required: without it, relevance pagination returns a
    // different page on every request.
    const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT "id"
      FROM "Product"
      WHERE to_tsvector('russian', COALESCE("searchText", '')) @@ plainto_tsquery('russian', ${q})
         OR "searchText" ILIKE ${likeQuery}
      ORDER BY ts_rank(to_tsvector('russian', COALESCE("searchText", '')), plainto_tsquery('russian', ${q})) DESC, "id" ASC
    `;
    return rows.map((row) => row.id);
  }

  private offerScope(cityId: string, retailers: readonly string[]) {
    return {
      cityId,
      ...(retailers.length > 0 ? { retailerCode: { in: [...retailers] } } : {}),
    };
  }

  private includeForCity(cityId: string, retailers: readonly string[] = []) {
    return {
      offers: { where: this.offerScope(cityId, retailers), orderBy: { priceValue: "asc" as const } },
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

  private buildOrderBy(query: ParsedProductsQuery): Prisma.ProductOrderByWithRelationInput[] {
    if (query.sort === "protein_desc") {
      return [{ nutrition: { proteinPer100g: "desc" } }, { name: "asc" }];
    }
    if (query.sort === "name_asc") {
      return [{ name: "asc" }];
    }
    // relevance without q: stable name order. price_asc uses SQL helper instead.
    return [{ name: "asc" }];
  }

  private async orderIdsByMinOfferPrice(
    ids: string[],
    cityId: string,
    retailers: readonly string[],
    skip: number,
    take: number,
  ): Promise<string[]> {
    if (!ids.length) {
      return [];
    }
    const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT p.id
      FROM "Product" p
      LEFT JOIN (
        SELECT "productId", MIN("priceValue") AS min_price
        FROM "ProductOffer"
        WHERE "cityId" = ${cityId}
          ${retailers.length > 0 ? Prisma.sql`AND "retailerCode" IN (${Prisma.join(retailers)})` : Prisma.empty}
        GROUP BY "productId"
      ) prices ON prices."productId" = p.id
      WHERE p.id IN (${Prisma.join(ids)})
      ORDER BY prices.min_price ASC NULLS LAST, p.name ASC
      LIMIT ${take} OFFSET ${skip}
    `;
    return rows.map((row) => row.id);
  }

  private async loadCardsByIds(
    ids: string[],
    cityId: string,
    retailers: readonly string[] = [],
  ): Promise<ProductCardDto[]> {
    if (!ids.length) {
      return [];
    }
    const unordered = await this.prisma.product.findMany({
      where: { id: { in: ids } },
      include: this.includeForCity(cityId, retailers),
    });
    const byId = new Map(unordered.map((product) => [product.id, product]));
    return ids
      .map((id) => byId.get(id))
      .filter((product): product is ProductWithRelations => Boolean(product))
      .map((product) => this.toCard(product, cityId));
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

/**
 * Picks the freshest freshness label from the offers list.
 * Priority: fresh > stale > unknown; a single fresh offer overrides staleness.
 */
function pickBestOfferFreshness(offers: readonly ProductOfferDto[]): FreshnessState {
  if (offers.some((offer) => offer.freshness === "fresh")) {
    return "fresh";
  }
  if (offers.some((offer) => offer.freshness === "stale")) {
    return "stale";
  }
  return "unknown";
}

function withExternalBarcode(external: ExternalProductDto, barcode: string): ExternalProductDto {
  return external.barcode === barcode ? external : { ...external, barcode };
}
