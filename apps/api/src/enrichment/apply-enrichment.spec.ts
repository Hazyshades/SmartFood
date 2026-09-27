import { describe, expect, it, vi } from "vitest";
import type { BarcodeCandidate, CatalogProductSignature, OpenFoodFactsSearcher } from "@smartfood/ingest";
import { applyEnrichmentPlan, planEnrichment } from "./apply-enrichment.js";

function makeSearcher(fixture: Record<string, BarcodeCandidate[]>): OpenFoodFactsSearcher {
  return {
    async search(input) {
      const key = `${input.brand ?? ""}|${input.name}`;
      return fixture[key] ?? [];
    },
  };
}

describe("planEnrichment", () => {
  it("skips products whose top match falls below threshold", async () => {
    const products: CatalogProductSignature[] = [
      { productId: "p1", name: "Молоко 3,2%", brand: "Простоквашино", packageText: "950 мл" },
    ];
    const plan = await planEnrichment({
      products,
      searcher: makeSearcher({
        "Простоквашино|Молоко 3,2%": [
          { barcode: "1111111111111", name: "Огурцы соленые 500 г", brand: "Иной", packageText: "500 г" },
        ],
      }),
    });
    expect(plan.matched).toBe(0);
    expect(plan.skipped).toBe(1);
    expect(plan.updates.size).toBe(0);
    expect(plan.conflicts).toEqual([]);
  });

  it("records matches for products whose top candidate clears thresholds", async () => {
    const products: CatalogProductSignature[] = [
      { productId: "p1", name: "Молоко 3,2%", brand: "Простоквашино", packageText: "950 мл" },
    ];
    const plan = await planEnrichment({
      products,
      searcher: makeSearcher({
        "Простоквашино|Молоко 3,2%": [
          { barcode: "4600000000001", name: "Молоко 3,2%", brand: "Простоквашино", packageText: "950 мл" },
          { barcode: "1111111111111", name: "Кефир 1%", brand: "Иной", packageText: "500 мл" },
        ],
      }),
    });
    expect(plan.matched).toBe(1);
    expect(plan.updates.get("p1")?.barcode).toBe("4600000000001");
    expect(plan.conflicts).toEqual([]);
  });

  it("marks two products that claim the same EAN as a conflict — no update, no merge", async () => {
    const products: CatalogProductSignature[] = [
      { productId: "p1", name: "Молоко 3,2%", brand: "Простоквашино", packageText: "950 мл" },
      { productId: "p2", name: "Молоко 3.2 процента", brand: "Простоквашино", packageText: "950 мл" },
    ];
    const identicalCandidates: BarcodeCandidate[] = [
      { barcode: "4600000000001", name: "Молоко 3,2%", brand: "Простоквашино", packageText: "950 мл" },
      { barcode: "1111111111111", name: "Кефир 1%", brand: "Иной", packageText: "500 мл" },
    ];
    const plan = await planEnrichment({
      products,
      searcher: makeSearcher({
        "Простоквашино|Молоко 3,2%": identicalCandidates,
        "Простоквашино|Молоко 3.2 процента": identicalCandidates,
      }),
    });
    expect(plan.matched).toBe(2);
    expect(plan.updates.size).toBe(0);
    expect(plan.conflicts).toHaveLength(1);
    expect(plan.conflicts[0]).toMatchObject({ barcode: "4600000000001" });
    expect(plan.conflicts[0].productIds).toEqual(expect.arrayContaining(["p1", "p2"]));
    for (const decision of plan.decisions) {
      expect(decision.action).toBe("conflict");
    }
  });

  it("invokes onProgress and honours a custom sleep", async () => {
    const sleep = vi.fn(async () => undefined);
    const onProgress = vi.fn();
    await planEnrichment({
      products: [
        { productId: "p1", name: "A", brand: null, packageText: null },
        { productId: "p2", name: "B", brand: null, packageText: null },
      ],
      searcher: makeSearcher({}),
      onProgress,
      sleepMs: 5,
      sleep,
    });
    expect(onProgress).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it("keeps scanning after one product fails and records why", async () => {
    const products: CatalogProductSignature[] = [
      { productId: "p1", name: "Молоко 3,2%", brand: "Простоквашино", packageText: "950 мл" },
      { productId: "p2", name: "Кефир 1%", brand: "Простоквашино", packageText: "500 мл" },
      { productId: "p3", name: "Сметана 20%", brand: "Простоквашино", packageText: "400 г" },
    ];
    const good: Record<string, BarcodeCandidate[]> = {
      "Простоквашино|Кефир 1%": [
        { barcode: "4600000000002", name: "Кефир 1%", brand: "Простоквашино", packageText: "500 мл" },
      ],
      "Простоквашино|Сметана 20%": [
        { barcode: "4600000000003", name: "Сметана 20%", brand: "Простоквашино", packageText: "400 г" },
      ],
    };
    const plan = await planEnrichment({
      products,
      searcher: {
        async search(input) {
          if (input.name.startsWith("Молоко")) {
            throw new Error("503 Service Unavailable");
          }
          return good[`${input.brand ?? ""}|${input.name}`] ?? [];
        },
      },
    });

    expect(plan.decisions).toHaveLength(3);
    expect(plan.matched).toBe(2);
    expect(plan.updates.get("p2")?.barcode).toBe("4600000000002");
    expect(plan.updates.get("p3")?.barcode).toBe("4600000000003");
    const failed = plan.decisions.find((d) => d.productId === "p1");
    expect(failed).toMatchObject({ action: "skip" });
    expect(failed?.error).toContain("503");
  });
});

describe("applyEnrichmentPlan", () => {
  it("routes updates to applyMatch and conflicts to applyConflict", async () => {
    const applyMatch = vi.fn(async () => undefined);
    const applyConflict = vi.fn(async () => undefined);
    await applyEnrichmentPlan(
      {
        scanned: 3,
        matched: 2,
        skipped: 0,
        decisions: [
          { productId: "p1", action: "match", match: { barcode: "4600000000001", score: 0.9 } },
          { productId: "p2", action: "conflict", conflictWith: ["p3"] },
          { productId: "p3", action: "conflict", conflictWith: ["p2"] },
        ],
        updates: new Map([["p1", { barcode: "4600000000001", score: 0.9 }]]),
        conflicts: [{ barcode: "9999999999999", productIds: ["p2", "p3"] }],
      },
      { applyMatch, applyConflict },
    );
    expect(applyMatch).toHaveBeenCalledWith("p1", "4600000000001");
    expect(applyConflict).toHaveBeenCalledWith("p2");
    expect(applyConflict).toHaveBeenCalledWith("p3");
  });
});
