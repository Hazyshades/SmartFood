import { describe, expect, it } from "vitest";
import { resolveApiUrl } from "./api-url.js";

describe("resolveApiUrl", () => {
  it("uses the local API by default", () => {
    expect(resolveApiUrl(undefined)).toBe("http://localhost:3000");
  });

  it("normalizes an Android emulator API origin", () => {
    expect(resolveApiUrl("http://10.0.2.2:3000/")).toBe("http://10.0.2.2:3000");
  });
});
