import { describe, expect, it } from "vitest";
import { parseProductsQuery } from "./query.js";

describe("parseProductsQuery", () => {
  it("merges preset filters with explicit query filters", () => {
    const query = parseProductsQuery({
      cityId: "moscow",
      dietPreset: "fitness",
      excludeFlags: "contains_added_sugar",
      minProteinPer100g: "15",
      retailers: ["metro,pyaterochka"],
    });

    expect(query.cityId).toBe("moscow");
    expect(query.excludeFlags).toEqual(["contains_palm_oil", "contains_added_sugar"]);
    expect(query.minProteinPer100g).toBe(15);
    expect(query.retailers).toEqual(["metro", "pyaterochka"]);
  });

  it("uses preset macro defaults when explicit macro is absent", () => {
    const query = parseProductsQuery({ dietPreset: "high-protein" });
    expect(query.minProteinPer100g).toBe(10);
  });
});
