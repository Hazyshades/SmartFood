import "../src/env.js";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { Prisma, PrismaClient } from "@prisma/client";
import { filterPresets, type RetailerCode } from "@smartfood/shared";
import { createDefaultAdapters, loadNormalizedProducts, type NormalizedProductInput } from "@smartfood/ingest";

const prisma = new PrismaClient();
const __dirname = dirname(fileURLToPath(import.meta.url));
const dataRoot = process.env.SMARTFOOD_DATA_ROOT ?? resolve(__dirname, "..", "..", "..");

const cities = [
  { id: "moscow", name: "Москва", timezone: "Europe/Moscow" },
  { id: "spb", name: "Санкт-Петербург", timezone: "Europe/Moscow" },
];

const retailers: Array<{ code: RetailerCode; name: string }> = [
  { code: "pyaterochka", name: "Пятёрочка" },
  { code: "metro", name: "METRO" },
  { code: "magnit", name: "Магнит" },
  { code: "vkusvill", name: "ВкусВилл" },
  { code: "dixy", name: "Дикси" },
  { code: "kuper", name: "Kuper" },
];

async function main(): Promise<void> {
  for (const city of cities) {
    await prisma.city.upsert({ where: { id: city.id }, create: city, update: city });
  }

  for (const retailer of retailers) {
    await prisma.retailer.upsert({ where: { code: retailer.code }, create: retailer, update: retailer });
  }

  await seedReferenceStores();
  await seedFilterPresets();

  const products = await loadNormalizedProducts(createDefaultAdapters(dataRoot), {
    cityId: "moscow",
    cityName: "Москва",
    referenceStoreCode: "moscow-reference",
    referenceStoreName: "Reference store, Moscow",
  });

  await importNormalizedProducts(products);
  console.log(`Seeded ${products.length} normalized product observations from ${dataRoot}`);
}

async function seedReferenceStores(): Promise<void> {
  const stores = [
    { cityId: "moscow", retailerCode: "pyaterochka", storeCode: "35XY", storeName: "Пятёрочка, Москва reference", address: "Москва" },
    { cityId: "moscow", retailerCode: "metro", storeCode: "metro-default", storeName: "METRO, Москва reference", address: "Москва" },
    { cityId: "moscow", retailerCode: "magnit", storeCode: "magnit-default", storeName: "Магнит, Москва reference", address: "Москва" },
    { cityId: "moscow", retailerCode: "vkusvill", storeCode: "vkusvill-default", storeName: "ВкусВилл, Москва reference", address: "Москва" },
    { cityId: "moscow", retailerCode: "dixy", storeCode: "dixy-default", storeName: "Дикси, Москва reference", address: "Москва" },
  ];

  for (const store of stores) {
    await prisma.referenceStore.upsert({
      where: {
        cityId_retailerCode_storeCode: {
          cityId: store.cityId,
          retailerCode: store.retailerCode,
          storeCode: store.storeCode,
        },
      },
      create: store,
      update: store,
    });
  }
}

async function seedFilterPresets(): Promise<void> {
  for (const preset of filterPresets) {
    await prisma.filterPreset.upsert({
      where: { slug: preset.slug },
      create: {
        slug: preset.slug,
        name: preset.name,
        description: preset.description,
        includeFlags: preset.includeFlags,
        excludeFlags: preset.excludeFlags,
        minProteinPer100g: decimalOrNull(preset.minProteinPer100g),
        maxCarbsPer100g: decimalOrNull(preset.maxCarbsPer100g),
      },
      update: {
        name: preset.name,
        description: preset.description,
        includeFlags: preset.includeFlags,
        excludeFlags: preset.excludeFlags,
        minProteinPer100g: decimalOrNull(preset.minProteinPer100g),
        maxCarbsPer100g: decimalOrNull(preset.maxCarbsPer100g),
      },
    });
  }
}

async function importNormalizedProducts(products: NormalizedProductInput[]): Promise<void> {
  await prisma.rawProductSnapshot.deleteMany({});
  await prisma.productOffer.deleteMany({});

  for (const item of products) {
    const product = await prisma.product.upsert({
      where: { canonicalKey: item.canonicalKey },
      create: {
        canonicalKey: item.canonicalKey,
        barcode: item.barcode,
        name: item.name,
        brand: item.brand,
        packageText: item.packageText,
        imageUrls: item.imageUrls,
        searchText: item.searchText,
      },
      update: {
        barcode: item.barcode,
        name: item.name,
        brand: item.brand,
        packageText: item.packageText,
        imageUrls: item.imageUrls,
        searchText: item.searchText,
      },
    });

    await prisma.productSourceLink.upsert({
      where: {
        retailerCode_sourceProductId: {
          retailerCode: item.retailerCode,
          sourceProductId: item.sourceProductId,
        },
      },
      create: {
        productId: product.id,
        retailerCode: item.retailerCode,
        sourceProductId: item.sourceProductId,
        sourceUrl: item.sourceUrl,
      },
      update: {
        productId: product.id,
        sourceUrl: item.sourceUrl,
      },
    });

    await prisma.rawProductSnapshot.create({
      data: {
        source: item.rawSnapshot.source,
        retailerCode: item.rawSnapshot.retailerCode,
        sourceProductId: item.rawSnapshot.sourceProductId,
        sourceUrl: item.rawSnapshot.sourceUrl,
        cityId: item.rawSnapshot.cityId,
        referenceStoreCode: item.rawSnapshot.referenceStoreCode,
        payload: item.rawSnapshot.payload as Prisma.InputJsonValue,
        fetchedAt: item.rawSnapshot.fetchedAt,
      },
    });

    await prisma.productOffer.create({
      data: {
        productId: product.id,
        cityId: item.offer.cityId,
        retailerCode: item.offer.retailerCode,
        retailerName: item.offer.retailerName,
        referenceStoreCode: item.offer.referenceStoreCode,
        referenceStoreName: item.offer.referenceStoreName,
        priceValue: decimalOrNull(item.offer.priceValue),
        priceCurrency: item.offer.priceCurrency,
        availability: item.offer.availability,
        sourceUrl: item.offer.sourceUrl,
        observedAt: item.offer.observedAt,
      },
    });

    await prisma.nutritionFact.upsert({
      where: { productId: product.id },
      create: {
        productId: product.id,
        proteinPer100g: decimalOrNull(item.nutrition.proteinPer100g),
        fatPer100g: decimalOrNull(item.nutrition.fatPer100g),
        carbsPer100g: decimalOrNull(item.nutrition.carbsPer100g),
        kcalPer100g: decimalOrNull(item.nutrition.kcalPer100g),
        confidence: item.nutrition.confidence,
        source: item.nutrition.source,
      },
      update: {
        proteinPer100g: decimalOrNull(item.nutrition.proteinPer100g),
        fatPer100g: decimalOrNull(item.nutrition.fatPer100g),
        carbsPer100g: decimalOrNull(item.nutrition.carbsPer100g),
        kcalPer100g: decimalOrNull(item.nutrition.kcalPer100g),
        confidence: item.nutrition.confidence,
        source: item.nutrition.source,
      },
    });

    if (item.ingredientsText) {
      await prisma.ingredientText.upsert({
        where: { productId: product.id },
        create: {
          productId: product.id,
          rawText: item.ingredientsText,
          confidence: item.ingredientsConfidence,
          source: item.source,
        },
        update: {
          rawText: item.ingredientsText,
          confidence: item.ingredientsConfidence,
          source: item.source,
        },
      });
    }

    await prisma.ingredientFlag.deleteMany({ where: { productId: product.id } });
    await prisma.ingredientFlag.createMany({
      data: item.flags.map((flag) => ({
        productId: product.id,
        flagKey: flag.key,
        value: flag.value,
        confidence: flag.confidence,
        matchedTerms: flag.matchedTerms,
        reason: flag.reason,
      })),
    });
  }
}

function decimalOrNull(value: number | null | undefined): Prisma.Decimal | null {
  return value === null || value === undefined ? null : new Prisma.Decimal(value);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
