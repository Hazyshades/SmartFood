import { describe, expect, it } from "vitest";
import { createInMemoryLocalStore } from "../local-store/index.js";
import { createPersistentInstallStorage } from "./install-storage.js";

const validUuid = "1c8e5a3b-3a2d-4f9c-9c8d-b93bcadd9ff1";
const otherUuid = "22222222-2222-4222-8222-222222222222";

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
    await first.hydrate();
    first.write(validUuid);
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

  it("adopts the persisted id over one minted before hydration resolved", async () => {
    const store = createInMemoryLocalStore();
    const first = createPersistentInstallStorage(store);
    await first.hydrate();
    first.write(validUuid);
    await Promise.resolve();
    await Promise.resolve();

    // Second launch: resolveInstallId runs synchronously and mints a fresh id
    // before hydrate() has read the store. The stored id must still win.
    const second = createPersistentInstallStorage(store);
    second.write(otherUuid);
    await second.hydrate();

    expect(second.read()).toBe(validUuid);
  });

  it("does not let an early write clobber the stored id on disk", async () => {
    const store = createInMemoryLocalStore();
    const first = createPersistentInstallStorage(store);
    await first.hydrate();
    first.write(validUuid);
    await Promise.resolve();
    await Promise.resolve();

    const second = createPersistentInstallStorage(store);
    second.write(otherUuid);
    await second.hydrate();
    await Promise.resolve();
    await Promise.resolve();

    const third = createPersistentInstallStorage(store);
    await third.hydrate();
    expect(third.read()).toBe(validUuid);
  });

  it("persists an id written before hydration when nothing was stored", async () => {
    const store = createInMemoryLocalStore();
    const first = createPersistentInstallStorage(store);
    first.write(otherUuid);
    await first.hydrate();
    await Promise.resolve();
    await Promise.resolve();

    const second = createPersistentInstallStorage(store);
    await second.hydrate();
    expect(second.read()).toBe(otherUuid);
  });
});
