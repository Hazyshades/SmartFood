import "../src/env.js";
import { Prisma, PrismaClient } from "@prisma/client";
import { filterPresets, type RetailerCode } from "@smartfood/shared";
import { ingestDefaultCatalog } from "../src/ingestion/load-default-catalog.js";

const prisma = new PrismaClient();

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

  const { dataRoot, products, result } = await ingestDefaultCatalog(prisma, { trigger: "seed" });
  console.log(
    `Seeded reference data and ingested ${products} observations via run ${result.runId} from ${dataRoot}`,
  );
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
