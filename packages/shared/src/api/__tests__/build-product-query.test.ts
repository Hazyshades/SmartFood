import { describe, expect, it } from "vitest";
import { buildProductQuery } from "../build-product-query.js";

describe("buildProductQuery", () => {
  it("encodes the catalogue filter contract used by web and mobile", () => {
    const query = buildProductQuery({
      cityId: "moscow",
      pageSize: 48,
      q: " творог ",
      dietPreset: "fitness",
      minProteinPer100g: 10,
      sort: "price_asc",
      retailers: ["metro", "pyaterochka"],
      excludeFlags: ["contains_palm_oil", "contains_added_sugar"],
    });

    const params = new URLSearchParams(query);
    expect(params.get("cityId")).toBe("moscow");
    expect(params.get("pageSize")).toBe("48");
    expect(params.get("q")).toBe("творог");
    expect(params.get("dietPreset")).toBe("fitness");
    expect(params.get("minProteinPer100g")).toBe("10");
    expect(params.get("sort")).toBe("price_asc");
    expect(params.getAll("retailers")).toEqual(["metro", "pyaterochka"]);
    expect(params.getAll("excludeFlags")).toEqual(["contains_palm_oil", "contains_added_sugar"]);
  });

  it("omits relevance sort and non-positive protein thresholds", () => {
    const query = buildProductQuery({
      cityId: "moscow",
      pageSize: 40,
      sort: "relevance",
      minProteinPer100g: 0,
      q: "   ",
    });

    const params = new URLSearchParams(query);
    expect(params.get("sort")).toBeNull();
    expect(params.get("minProteinPer100g")).toBeNull();
    expect(params.get("q")).toBeNull();
    expect(params.get("pageSize")).toBe("40");
  });
});
