import "../src/env.js";
import { PrismaClient } from "@prisma/client";
import { productEventNames } from "@smartfood/shared";

const prisma = new PrismaClient();

const FUNNEL_STEPS = ["search_performed", "product_opened", "store_link_clicked"] as const;
const HEALTH_COUNTERS = ["stale_data_shown", "api_error"] as const;

async function main(): Promise<void> {
  const daysArg = process.argv.find((arg) => arg.startsWith("--days="));
  const days = daysArg ? Number(daysArg.slice("--days=".length)) : 7;
  if (!Number.isFinite(days) || days <= 0) {
    throw new Error("--days must be a positive number, e.g. --days=7");
  }
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const grouped = await prisma.productEvent.groupBy({
    by: ["name"],
    where: { occurredAt: { gte: since } },
    _count: { _all: true },
  });
  const eventCounts = new Map(grouped.map((row) => [row.name, row._count._all]));

  const funnel = [];
  for (const step of FUNNEL_STEPS) {
    const installs = await prisma.productEvent.groupBy({
      by: ["installId"],
      where: { name: step, occurredAt: { gte: since } },
    });
    funnel.push({ step, events: eventCounts.get(step) ?? 0, uniqueInstalls: installs.length });
  }

  console.log(
    JSON.stringify(
      {
        periodDays: days,
        since: since.toISOString(),
        funnel,
        health: Object.fromEntries(HEALTH_COUNTERS.map((name) => [name, eventCounts.get(name) ?? 0])),
        totalsByName: Object.fromEntries(productEventNames.map((name) => [name, eventCounts.get(name) ?? 0])),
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
