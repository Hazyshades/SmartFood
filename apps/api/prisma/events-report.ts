import "../src/env.js";
import { PrismaClient } from "@prisma/client";
import {
  computeEventsReport,
  formatEventsReport,
  type EventsReportRow,
} from "../src/events/events-report.js";

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const daysArg = process.argv.find((arg) => arg.startsWith("--days="));
  const days = daysArg ? Number(daysArg.slice("--days=".length)) : 7;
  if (!Number.isFinite(days) || days <= 0) {
    throw new Error("--days must be a positive number, e.g. --days=7");
  }

  const formatArg = process.argv.find((arg) => arg.startsWith("--format="));
  const format = formatArg ? formatArg.slice("--format=".length) : "json";
  if (format !== "json" && format !== "csv") {
    throw new Error("--format must be json or csv");
  }

  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const rows = await prisma.productEvent.findMany({
    where: { occurredAt: { gte: since } },
    select: {
      name: true,
      client: true,
      installId: true,
      occurredAt: true,
    },
  });
  const events: EventsReportRow[] = [];
  for (const row of rows) {
    events.push({ ...row, props: {} });
  }

  const report = computeEventsReport(events, { periodDays: days, since });
  console.log(formatEventsReport(report, format));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
