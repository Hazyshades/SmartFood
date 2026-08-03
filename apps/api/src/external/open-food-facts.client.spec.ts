import { describe, expect, it } from "vitest";
import { toExternalProduct } from "./open-food-facts.client.js";

describe("toExternalProduct", () => {
  it("returns null when status is not 1", () => {
    expect(toExternalProduct("4600000000001", { status: 0 })).toBeNull();
    expect(toExternalProduct("4600000000001", null)).toBeNull();
    expect(toExternalProduct("4600000000001", { status: 1 })).toBeNull();
  });

  it("returns null when the payload has no product name", () => {
    expect(
      toExternalProduct("4600000000001", {
        status: 1,
        product: { brands: "X", ingredients_text: "молоко" },
      }),
    ).toBeNull();
  });

  it("prefers Russian variants and always attaches a source URL", () => {
    const dto = toExternalProduct("4600000000001", {
      status: 1,
      product: {
        product_name: "Milk 3.2%",
        product_name_ru: "Молоко 3,2%",
        brands: "Простоквашино",
        image_front_url: "https://example.test/milk.jpg",
        ingredients_text_ru: "молоко коровье",
        nutriments: {
          proteins_100g: 3,
          fat_100g: 2,
          carbohydrates_100g: 4,
          "energy-kcal_100g": 50,
        },
      },
    });
    expect(dto).not.toBeNull();
    expect(dto?.name).toBe("Молоко 3,2%");
    expect(dto?.brand).toBe("Простоквашино");
    expect(dto?.ingredientsText).toBe("молоко коровье");
    expect(dto?.imageUrl).toBe("https://example.test/milk.jpg");
    expect(dto?.sourceUrl).toContain("world.openfoodfacts.org/product/4600000000001");
    expect(dto?.nutrition?.confidence).toBe("likely");
    expect(dto?.nutrition?.proteinPer100g).toBe(3);
    expect(dto?.nutrition?.kcalPer100g).toBe(50);
  });

  it("keeps nutrition null when all macros are missing", () => {
    const dto = toExternalProduct("4600000000001", {
      status: 1,
      product: { product_name: "Cheese", nutriments: {} },
    });
    expect(dto?.nutrition).toBeNull();
  });
});
