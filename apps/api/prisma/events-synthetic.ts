import { randomUUID } from "node:crypto";
import "../src/env.js";
import { PrismaClient, Prisma } from "@prisma/client";
import { EVENTS_BATCH_MAX } from "@smartfood/shared";
import { computeEventsReport, formatEventsReport } from "../src/events/events-report.js";
import { generateSyntheticEvents, SYNTHETIC_INSTALL_ID_PREFIX } from "../src/events/events-synthetic.js";

interface CliArgs {
  seed: number;
  days: number;
  installs: number;
  format: "json" | "csv";
  dryRun: boolean;
  purge: boolean;
  skipInsert: boolean;
  printReport: boolean;
}

function parseArgs(argv: readonly string[]): CliArgs {
  const args: CliArgs = {
    seed: 42,
    days: 7,
    installs: 20,
    format: "json",
    dryRun: false,
    purge: false,
    skipInsert: false,
    printReport: true,
  };
  for (const arg of argv.slice(2)) {
    if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--purge") args.purge = true;
    else if (arg === "--skip-insert") args.skipInsert = true;
    else if (arg === "--no-report") args.printReport = false;
    else if (arg.startsWith("--seed=")) args.seed = parsePositiveInt(arg, "seed");
    else if (arg.startsWith("--days=")) args.days = parsePositiveInt(arg, "days");
    else if (arg.startsWith("--installs=")) args.installs = parsePositiveInt(arg, "installs");
    else if (arg.startsWith("--format=")) {
      const value = arg.slice("--format=".length);
      if (value !== "json" && value !== "csv") {
        throw new Error("--format must be json or csv");
      }
      args.format = value;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return args;
}

function parsePositiveInt(arg: string, name: string): number {
  const raw = arg.slice(arg.indexOf("=") + 1);
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0 || !Number.isInteger(value)) {
    throw new Error(`--${name} must be a positive integer`);
  }
  return value;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv);
  const now = new Date();
  const since = new Date(now.getTime() - args.days * 24 * 60 * 60 * 1000);
  const rows = generateSyntheticEvents({
    seed: args.seed,
    days: args.days,
    installs: args.installs,
    now,
  });

  if (args.dryRun) {
    if (args.printReport) {
      const report = computeEventsReport(rows, { periodDays: args.days, since });
      process.stdout.write(`${formatEventsReport(report, args.format)}\n`);
    } else {
      process.stdout.write(`[dry-run] generated ${rows.length} events for ${args.installs} synthetic installs over ${args.days} days\n`);
    }
    return;
  }

  const prisma = new PrismaClient();
  try {
    if (args.purge) {
      const purged = await prisma.productEvent.deleteMany({
        where: { installId: { startsWith: SYNTHETIC_INSTALL_ID_PREFIX } },
      });
      process.stderr.write(`[events-synthetic] purged ${purged.count} synthetic rows\n`);
    }

    if (!args.skipInsert) {
      const inserts = rows.map((row) => ({
        eventId: randomUUID(),
        installId: row.installId,
        sessionId: null,
        client: row.client,
        appVersion: "synthetic",
        name: row.name,
        occurredAt: row.occurredAt,
        props: row.props as Prisma.InputJsonValue,
      }));
      // Chunk on the shared batch max so a large --installs run does not
      // exceed the same envelope size the HTTP endpoint accepts.
      let inserted = 0;
      for (let i = 0; i < inserts.length; i += EVENTS_BATCH_MAX) {
        const chunk = inserts.slice(i, i + EVENTS_BATCH_MAX);
        const result = await prisma.productEvent.createMany({ data: chunk, skipDuplicates: true });
        inserted += result.count;
      }
      process.stderr.write(`[events-synthetic] inserted ${inserted}/${inserts.length} synthetic rows\n`);
    }

    if (args.printReport) {
      const dbRows = await prisma.productEvent.findMany({
        where: { occurredAt: { gte: since } },
        select: { name: true, client: true, installId: true, occurredAt: true },
      });
      const events = dbRows.map((row) => ({ ...row, props: {} }));
      const report = computeEventsReport(events, { periodDays: args.days, since });
      process.stdout.write(`${formatEventsReport(report, args.format)}\n`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  process.exitCode = 1;
});
