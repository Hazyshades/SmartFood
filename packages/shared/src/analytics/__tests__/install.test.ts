import { describe, expect, it } from "vitest";
import { defaultRandomUUID, resolveInstallId, type InstallStorage } from "../install.js";

function memoryStorage(initial: string | null = null): InstallStorage & { current: string | null } {
  const state = { current: initial };
  return {
    current: state.current,
    read: () => state.current,
    write: (id) => {
      state.current = id;
    },
  };
}

describe("resolveInstallId", () => {
  it("returns and persists a fresh id when storage is empty", () => {
    const storage = memoryStorage();
    const id = resolveInstallId({ storage, randomUUID: () => "018f6b2a-6f6e-4c60-9d7a-2f9d8f3aabcd" });
    expect(id).toBe("018f6b2a-6f6e-4c60-9d7a-2f9d8f3aabcd");
    expect(storage.read()).toBe(id);
  });

  it("reuses a valid stored id and does not regenerate", () => {
    const storage = memoryStorage("018f6b2a-6f6e-4c60-9d7a-2f9d8f3a1111");
    let calls = 0;
    const id = resolveInstallId({
      storage,
      randomUUID: () => {
        calls += 1;
        return "unused";
      },
    });
    expect(id).toBe("018f6b2a-6f6e-4c60-9d7a-2f9d8f3a1111");
    expect(calls).toBe(0);
  });

  it("overwrites and regenerates when the stored value is not a UUID", () => {
    const storage = memoryStorage("legacy-value");
    const id = resolveInstallId({ storage, randomUUID: () => "018f6b2a-6f6e-4c60-9d7a-2f9d8f3a2222" });
    expect(id).toBe("018f6b2a-6f6e-4c60-9d7a-2f9d8f3a2222");
    expect(storage.read()).toBe(id);
  });

  it("works without storage and returns a new UUID every call", () => {
    let counter = 0;
    const id1 = resolveInstallId({
      randomUUID: () => {
        counter += 1;
        return `018f6b2a-6f6e-4c60-9d7a-2f9d8f3a30${counter.toString().padStart(2, "0")}`;
      },
    });
    const id2 = resolveInstallId({
      randomUUID: () => {
        counter += 1;
        return `018f6b2a-6f6e-4c60-9d7a-2f9d8f3a30${counter.toString().padStart(2, "0")}`;
      },
    });
    expect(id1).not.toBe(id2);
  });
});

describe("defaultRandomUUID", () => {
  it("produces a lowercase-hex UUID v4 shape", () => {
    const id = defaultRandomUUID();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
