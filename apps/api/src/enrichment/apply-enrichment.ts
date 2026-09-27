import type {
  BarcodeCandidate,
  BarcodeMatchResult,
  CatalogProductSignature,
  OpenFoodFactsSearcher,
} from "@smartfood/ingest";
import { matchBarcodeCandidates } from "@smartfood/ingest";

export interface EnrichmentDecision {
  productId: string;
  action: "match" | "skip" | "conflict";
  match?: BarcodeMatchResult;
  conflictWith?: string[];
  error?: string;
}

export interface EnrichmentPlan {
  decisions: EnrichmentDecision[];
  updates: Map<string, { barcode: string; score: number }>;
  conflicts: Array<{ barcode: string; productIds: string[] }>;
  scanned: number;
  matched: number;
  skipped: number;
}

export interface EnrichmentInput {
  products: readonly CatalogProductSignature[];
  searcher: OpenFoodFactsSearcher;
  minScore?: number;
  minDelta?: number;
  onProgress?: (index: number, total: number) => void;
  sleepMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Runs the fuzzy match for each product, tags conflicts, and returns a plan
 * that a caller either applies to the DB (via `applyEnrichmentPlan`) or prints
 * under `--dry-run`. Pure w.r.t. the DB: no Prisma writes.
 */
export async function planEnrichment(input: EnrichmentInput): Promise<EnrichmentPlan> {
  const decisions: EnrichmentDecision[] = [];
  const barcodeToProducts = new Map<string, string[]>();
  const total = input.products.length;
  const sleepFn = input.sleep ?? defaultSleep;

  let matched = 0;
  let skipped = 0;

  for (let index = 0; index < input.products.length; index += 1) {
    const product = input.products[index];
    input.onProgress?.(index, total);

    // A live source hiccup on one product must not discard the whole batch:
    // a single 429 or malformed payload would otherwise lose every match.
    let candidates: BarcodeCandidate[];
    try {
      candidates = await input.searcher.search({ name: product.name, brand: product.brand });
    } catch (error) {
      decisions.push({
        productId: product.productId,
        action: "skip",
        error: error instanceof Error ? error.message : String(error),
      });
      skipped += 1;
      if (input.sleepMs && input.sleepMs > 0 && index + 1 < total) {
        await sleepFn(input.sleepMs);
      }
      continue;
    }
    const match = matchBarcodeCandidates(product, candidates, {
      minScore: input.minScore,
      minDelta: input.minDelta,
    });

    if (!match) {
      decisions.push({ productId: product.productId, action: "skip" });
      skipped += 1;
    } else {
      decisions.push({ productId: product.productId, action: "match", match });
      matched += 1;
      const list = barcodeToProducts.get(match.barcode) ?? [];
      list.push(product.productId);
      barcodeToProducts.set(match.barcode, list);
    }

    if (input.sleepMs && input.sleepMs > 0 && index + 1 < total) {
      await sleepFn(input.sleepMs);
    }
  }

  const conflicts: Array<{ barcode: string; productIds: string[] }> = [];
  const updates = new Map<string, { barcode: string; score: number }>();

  for (const decision of decisions) {
    if (decision.action !== "match" || !decision.match) {
      continue;
    }
    const claimants = barcodeToProducts.get(decision.match.barcode) ?? [];
    if (claimants.length > 1) {
      decision.action = "conflict";
      decision.conflictWith = claimants.filter((id) => id !== decision.productId);
    } else {
      updates.set(decision.productId, { barcode: decision.match.barcode, score: decision.match.score });
    }
  }

  for (const [barcode, ids] of barcodeToProducts) {
    if (ids.length > 1) {
      conflicts.push({ barcode, productIds: [...ids] });
    }
  }

  return { decisions, updates, conflicts, scanned: total, matched, skipped };
}

/**
 * Applies a plan to Prisma. `applyProduct` receives a decision so tests can
 * verify the exact write shape without a running database.
 */
export interface EnrichmentApply {
  applyMatch(productId: string, barcode: string): Promise<void>;
  applyConflict(productId: string): Promise<void>;
}

export async function applyEnrichmentPlan(plan: EnrichmentPlan, apply: EnrichmentApply): Promise<void> {
  for (const decision of plan.decisions) {
    if (decision.action === "match" && decision.match) {
      const update = plan.updates.get(decision.productId);
      if (update) {
        await apply.applyMatch(decision.productId, update.barcode);
      }
    } else if (decision.action === "conflict") {
      await apply.applyConflict(decision.productId);
    }
  }
}

function defaultSleep(ms: number): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  setTimeout(resolve, ms);
  return promise;
}
