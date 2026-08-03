import { describe, expect, it } from "vitest";
import { createStaleGuard } from "./stale-guard.js";

describe("createStaleGuard", () => {
  it("emits once for each screen in a session", () => {
    const guard = createStaleGuard();

    expect(guard.shouldEmit("catalogue")).toBe(true);
    expect(guard.shouldEmit("catalogue")).toBe(false);
    expect(guard.shouldEmit("comparison")).toBe(true);
    expect(guard.shouldEmit("comparison")).toBe(false);
  });
});
