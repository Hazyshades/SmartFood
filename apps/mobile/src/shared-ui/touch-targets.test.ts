import { describe, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({
  StyleSheet: {
    create: <T>(definitions: T) => definitions,
    hairlineWidth: 1,
  },
}));

// This test intentionally loads styles after the node-only React Native mock.

const { pressableStyleNames, styles } = await import("./styles.js");

const dimensionKeys: Record<string, true> = { height: true, minHeight: true, width: true, minWidth: true };

describe("mobile touch targets", () => {
  it("keeps every Pressable-like style dimension at or above 44 points", () => {
    for (const [name, style] of Object.entries(styles)) {
      if (!pressableStyleNames[name]) {
        continue;
      }
      const dimensions = Object.entries(style)
        .filter(([key]) => dimensionKeys[key])
        .map(([, value]) => value)
        .filter((value): value is number => typeof value === "number");

      expect(dimensions, `${name} must define touch dimensions`).not.toHaveLength(0);
      expect(dimensions.some((value) => value >= 44), `${name} needs a 44-point dimension`).toBe(true);
      expect(dimensions.every((value) => value >= 44), `${name} dimensions must be at least 44`).toBe(true);
    }
  });
});
