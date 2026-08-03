import { describe, expect, it } from "vitest";
import { createStaleGuard } from "./stale-guard.js";

describe("createStaleGuard", () => {
  it("permits the first stale banner for each screen only", () => {
    const guard = createStaleGuard();

    expect(guard.shouldEmit("catalogue")).toBe(true);
    expect(guard.shouldEmit("catalogue")).toBe(false);
    expect(guard.shouldEmit("comparison")).toBe(true);
  });
});
