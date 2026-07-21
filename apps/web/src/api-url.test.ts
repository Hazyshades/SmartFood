import { describe, expect, it } from "vitest";
import { resolveApiUrl } from "./api-url.js";

describe("resolveApiUrl", () => {
  it("uses the local API by default", () => {
    expect(resolveApiUrl(undefined)).toBe("http://localhost:3000");
  });

  it("normalizes an explicitly configured API origin", () => {
    expect(resolveApiUrl(" https://api.example.test/ ")).toBe("https://api.example.test");
  });
});
