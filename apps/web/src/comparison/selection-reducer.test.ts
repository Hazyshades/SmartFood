import { describe, expect, it } from "vitest";
import { canOpenSelection, isComparisonToggleKey, reduceComparisonSelection } from "./selection-context.js";

describe("comparison selection reducer", () => {
  it("allows comparison only for two or three selected products", () => {
    let selection = reduceComparisonSelection([], "one");
    expect(canOpenSelection(selection)).toBe(false);

    selection = reduceComparisonSelection(selection, "two");
    expect(canOpenSelection(selection)).toBe(true);

    selection = reduceComparisonSelection(selection, "three");
    expect(canOpenSelection(selection)).toBe(true);
  });

  it("silently keeps the shared three-product ceiling and toggles selected items off", () => {
    let selection = ["one", "two", "three"];

    selection = reduceComparisonSelection(selection, "four");
    expect(selection).toEqual(["one", "two", "three"]);

    selection = reduceComparisonSelection(selection, "two");
    expect(selection).toEqual(["one", "three"]);
  });
  it("recognizes Space and Enter as comparison-checkbox activations", () => {
    expect(isComparisonToggleKey("Enter")).toBe(true);
    expect(isComparisonToggleKey(" ")).toBe(true);
    expect(isComparisonToggleKey("Escape")).toBe(false);
  });
});
