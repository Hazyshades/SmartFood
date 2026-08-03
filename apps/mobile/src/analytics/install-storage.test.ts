import { describe, expect, it } from "vitest";
import { createInMemoryLocalStore } from "../local-store/index.js";
import { createPersistentInstallStorage } from "./install-storage.js";

const validUuid = "1c8e5a3b-3a2d-4f9c-9c8d-b93bcadd9ff1";

describe("createPersistentInstallStorage", () => {
  it("returns null before hydration and after hydration with an empty store", async () => {
    const store = createInMemoryLocalStore();
    const storage = createPersistentInstallStorage(store);
    expect(storage.read()).toBeNull();
    await storage.hydrate();
    expect(storage.read()).toBeNull();
  });

  it("reads a previously written id on the next launch", async () => {
    const store = createInMemoryLocalStore();
    const first = createPersistentInstallStorage(store);
    first.write(validUuid);
    // give the fire-and-forget write a tick to complete
    await Promise.resolve();
    await Promise.resolve();

    const second = createPersistentInstallStorage(store);
    await second.hydrate();
    expect(second.read()).toBe(validUuid);
  });

  it("keeps the just-written id in memory even before persistence resolves", () => {
    const store = createInMemoryLocalStore();
    const storage = createPersistentInstallStorage(store);
    storage.write(validUuid);
    expect(storage.read()).toBe(validUuid);
  });

  it("does not overwrite an in-memory id with the persisted one", async () => {
    const store = createInMemoryLocalStore();
    const first = createPersistentInstallStorage(store);
    first.write("11111111-1111-4111-8111-111111111111");
    await Promise.resolve();
    await Promise.resolve();

    const second = createPersistentInstallStorage(store);
    second.write("22222222-2222-4222-8222-222222222222");
    await second.hydrate();
    expect(second.read()).toBe("22222222-2222-4222-8222-222222222222");
  });
});
