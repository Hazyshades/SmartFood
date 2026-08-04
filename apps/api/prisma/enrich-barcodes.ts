import { join } from "node:path";
import "../src/env.js";
import { PrismaClient } from "@prisma/client";
import {
  DEFAULT_MIN_DELTA,
  DEFAULT_MIN_SCORE,
  FixtureOffSearcher,
  LiveOffSearcher,
  type OpenFoodFactsSearcher,
} from "@smartfood/ingest";
import { planEnrichment, applyEnrichmentPlan } from "../src/enrichment/apply-enrichment.js";

interface EnrichArgs {
  dryRun: boolean;
  source: "live" | "fixture";
  limit: number | null;
  retailerCode: string | null;
  minScore: number;
  minDelta: number;
  sleepMs: number;
  fixturesDir: string;
}

function parseArgs(argv: readonly string[]): EnrichArgs {
  const args: EnrichArgs = {
    dryRun: false,
    source: "fixture",
    limit: null,
    retailerCode: null,
    minScore: DEFAULT_MIN_SCORE,
    minDelta: DEFAULT_MIN_DELTA,
    sleepMs: 0,
    fixturesDir: join(process.cwd(), "apps/api/fixtures/off-search"),
  };
  for (const arg of argv.slice(2)) {
    if (arg === "--dry-run") {
      args.dryRun = true;
    } else if (arg.startsWith("--source=")) {
      const raw = arg.slice("--source=".length);
      if (raw !== "live" && raw !== "fixture") {
        throw new Error("--source must be 'live' or 'fixture'");
      }
      args.source = raw;
    } else if (arg.startsWith("--limit=")) {
      args.limit = parsePositiveInt(arg.slice("--limit=".length), "limit");
    } else if (arg.startsWith("--retailer=")) {
      args.retailerCode = arg.slice("--retailer=".length);
    } else if (arg.startsWith("--min-score=")) {
      args.minScore = parseFloatArg(arg.slice("--min-score=".length), "min-score");
    } else if (arg.startsWith("--min-delta=")) {
      args.minDelta = parseFloatArg(arg.slice("--min-delta=".length), "min-delta");
    } else if (arg.startsWith("--sleep-ms=")) {
      args.sleepMs = parsePositiveInt(arg.slice("--sleep-ms=".length), "sleep-ms");
    } else if (arg.startsWith("--fixtures-dir=")) {
      args.fixturesDir = arg.slice("--fixtures-dir=".length);
    } else {
      throw new Error(`Unknown flag: ${arg}`);
    }
  }
  return args;
}

function parsePositiveInt(raw: string, name: string): number {
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0 || !Number.isInteger(value)) {
    throw new Error(`--${name} must be a positive integer`);
  }
  return value;
}

function parseFloatArg(raw: string, name: string): number {
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(`--${name} must be a float in [0, 1]`);
  }
  return value;
}

function makeSearcher(args: EnrichArgs): OpenFoodFactsSearcher {
  if (args.source === "fixture") {
    return new FixtureOffSearcher({ fixturesDir: args.fixturesDir });
  }
  return new LiveOffSearcher();
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv);
  const prisma = new PrismaClient();
  try {
    const where: { barcode: null; sourceLinks?: { some: { retailerCode: string } } } = { barcode: null };
    if (args.retailerCode) {
      where.sourceLinks = { some: { retailerCode: args.retailerCode } };
    }
    const rows = await prisma.product.findMany({
      where,
      select: { id: true, name: true, brand: true, packageText: true },
      orderBy: { updatedAt: "desc" },
      take: args.limit ?? undefined,
    });
    const products = rows.map((row) => ({
      productId: row.id,
      name: row.name,
      brand: row.brand,
      packageText: row.packageText,
    }));
    console.log(`Enrichment: ${products.length} candidates (source=${args.source}, dry-run=${args.dryRun})`);

    const searcher = makeSearcher(args);
    const plan = await planEnrichment({
      products,
      searcher,
      minScore: args.minScore,
      minDelta: args.minDelta,
      sleepMs: args.sleepMs,
      onProgress: (index, total) => {
        if ((index + 1) % 25 === 0 || index + 1 === total) {
          console.log(`  progress: ${index + 1}/${total}`);
        }
      },
    });

    console.log(`Plan: matched=${plan.updates.size}, skipped=${plan.skipped}, conflicts=${plan.conflicts.length}`);
    for (const conflict of plan.conflicts) {
      console.log(`  conflict barcode=${conflict.barcode} productIds=${conflict.productIds.join(",")}`);
    }

    if (args.dryRun) {
      console.log("Dry run: no DB writes performed.");
      return;
    }

    await applyEnrichmentPlan(plan, {
      async applyMatch(productId, barcode) {
        await prisma.product.update({
          where: { id: productId },
          data: {
            barcode,
            barcodeSource: "openfoodfacts",
            barcodeConfidence: "likely",
          },
        });
      },
      async applyConflict(productId) {
        await prisma.product.update({
          where: { id: productId },
          data: {
            barcode: null,
            barcodeSource: null,
            barcodeConfidence: "conflict",
          },
        });
      },
    });
    console.log("Enrichment applied.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
