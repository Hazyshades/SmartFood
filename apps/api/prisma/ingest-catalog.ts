import "../src/env.js";
import { PrismaClient } from "@prisma/client";
import { ingestDefaultCatalog } from "../src/ingestion/load-default-catalog.js";

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const cityCount = await prisma.city.count();
  const retailerCount = await prisma.retailer.count();
  if (cityCount === 0 || retailerCount === 0) {
    throw new Error(
      "Reference data is missing. Run `npm run db:seed` once before `npm run ingest:catalog`.",
    );
  }

  const { dataRoot, products, result } = await ingestDefaultCatalog(prisma, { trigger: "cli" });
  console.log(
    JSON.stringify(
      {
        runId: result.runId,
        status: result.status,
        dataRoot,
        productsLoaded: products,
        productsUpserted: result.productsUpserted,
        offersUpserted: result.offersUpserted,
        snapshotsCreated: result.snapshotsCreated,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
