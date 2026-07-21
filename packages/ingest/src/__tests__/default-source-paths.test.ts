import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getDefaultSourcePaths } from "../index.js";

describe("default ingestion source paths", () => {
  it("keeps the Pyaterochka and Korotko fixture contract under one data root", () => {
    const dataRoot = join("external", "smartfood-data");

    expect(getDefaultSourcePaths(dataRoot)).toEqual({
      pyaterochkaProductResult: join(dataRoot, "pyaterochka", "product_result.json"),
      korotkoOut: join(dataRoot, "Korotko", "out"),
    });
  });
});
