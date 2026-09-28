import { describe, expect, it } from "vitest";
import { resolveApiUrl } from "./api-url.js";

describe("resolveApiUrl", () => {
  it("returns null when no API is configured so callers pick a fallback", () => {
    expect(resolveApiUrl(undefined)).toBeNull();
    expect(resolveApiUrl("   ")).toBeNull();
  });

  it("normalizes an explicitly configured API origin", () => {
    expect(resolveApiUrl(" https://api.example.test/ ")).toBe("https://api.example.test");
  });
});
