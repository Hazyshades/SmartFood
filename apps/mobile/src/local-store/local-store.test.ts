import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createInMemoryKeyValueStore, createInMemoryLocalStore } from "./memory.js";
import { createLocalStore } from "./local-store.js";

const savedSchema = z.object({
  savedAt: z.string(),
  productId: z.string(),
});

describe("LocalStore", () => {
  it("write persists a valid value and read returns it", async () => {
    const store = createInMemoryLocalStore();
    await store.write("saved:products", { savedAt: "2026-08-01T00:00:00Z", productId: "p1" }, savedSchema);
    const value = await store.read("saved:products", savedSchema);
    expect(value).toEqual({ savedAt: "2026-08-01T00:00:00Z", productId: "p1" });
  });

  it("read returns null for a missing key", async () => {
    const store = createInMemoryLocalStore();
    expect(await store.read("missing", savedSchema)).toBeNull();
  });

  it("read returns null for corrupted JSON instead of throwing", async () => {
    const backing = createInMemoryKeyValueStore();
    await backing.setItem("smartfood:v1:saved:products", "{oops");
    const store = createLocalStore(backing);
    expect(await store.read("saved:products", savedSchema)).toBeNull();
  });

  it("read returns null when JSON is valid but schema mismatches", async () => {
    const backing = createInMemoryKeyValueStore();
    await backing.setItem("smartfood:v1:saved:products", JSON.stringify({ productId: "p1" }));
    const store = createLocalStore(backing);
    expect(await store.read("saved:products", savedSchema)).toBeNull();
  });

  it("write with invalid value throws before touching storage", async () => {
    const backing = createInMemoryKeyValueStore();
    const store = createLocalStore(backing);
    const badValue = { productId: 42 } as unknown as z.infer<typeof savedSchema>;
    await expect(store.write("saved:products", badValue, savedSchema)).rejects.toThrow(/did not match schema/);
    expect(await backing.getItem("smartfood:v1:saved:products")).toBeNull();
  });

  it("serializes concurrent writes for the same key so the last one wins", async () => {
    let inflight = 0;
    let maxParallel = 0;
    const backing = createInMemoryKeyValueStore();
    const wrapped = {
      ...backing,
      async setItem(key: string, value: string) {
        inflight += 1;
        maxParallel = Math.max(maxParallel, inflight);
        await Promise.resolve();
        await Promise.resolve();
        await backing.setItem(key, value);
        inflight -= 1;
      },
    };
    const store = createLocalStore(wrapped);
    const writes = [1, 2, 3, 4].map((n) =>
      store.write("saved:products", { savedAt: "x", productId: `p${n}` }, savedSchema),
    );
    await Promise.all(writes);
    expect(maxParallel).toBe(1);
    const final = await store.read("saved:products", savedSchema);
    expect(final?.productId).toBe("p4");
  });

  it("remove drops the key so subsequent reads return null", async () => {
    const store = createInMemoryLocalStore();
    await store.write("saved:products", { savedAt: "x", productId: "p1" }, savedSchema);
    await store.remove("saved:products");
    expect(await store.read("saved:products", savedSchema)).toBeNull();
  });
});
