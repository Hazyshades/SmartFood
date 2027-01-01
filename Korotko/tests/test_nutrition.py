from __future__ import annotations

import unittest

from Korotko.nutrition import NUTRITION_FIELDS, extract_nutrition
from Korotko.page_extract import compact_product_from_page_data


class NutritionExtractionTests(unittest.TestCase):
    def test_extracts_explicit_per_100g_table_with_provenance(self) -> None:
        nutrition = extract_nutrition(
            {
                "Пищевая ценность": "на 100 г",
                "Белки": "3 г",
                "Жиры": "2,5 г",
                "Углеводы": "4,7 г",
                "Энергетическая ценность": "55 ккал",
            }
        )
        self.assertEqual(nutrition["basis_g"], 100)
        self.assertEqual(nutrition["confidence"], "confirmed")
        self.assertEqual(nutrition["protein_g"], 3.0)
        self.assertEqual(nutrition["fat_g"], 2.5)
        self.assertEqual(nutrition["carb_g"], 4.7)
        self.assertEqual(nutrition["kcal_per_100g"], 55.0)
        self.assertEqual(nutrition["fields"]["protein_g"]["source"], "general_info")

    def test_extracts_a_flattened_nutrition_block(self) -> None:
        nutrition = extract_nutrition(
            {},
            nutrition_text="Пищевая ценность на 100 г: белки 10 г, жиры 4 г, углеводы 15 г, энергетическая ценность 136 ккал.",
        )
        self.assertEqual([nutrition[field] for field in NUTRITION_FIELDS], [10.0, 4.0, 15.0, 136.0])
        self.assertEqual(nutrition["confidence"], "confirmed")

    def test_rejects_fat_percentage_subcomponents_and_portions(self) -> None:
        nutrition = extract_nutrition(
            {
                "Жирность": "26 %",
                "Аннотация к содержанию углеводов": "Из них клетчатка 7,8 г",
                "Аннотация к содержанию жиров": "Насыщенные жирные кислоты 1,2 г",
                "Энергетическая ценность на порцию": "191 ккал",
            }
        )
        self.assertTrue(all(nutrition[field] is None for field in NUTRITION_FIELDS))
        self.assertEqual(nutrition["confidence"], "unknown")

    def test_does_not_mistake_package_weight_for_nutrition_basis(self) -> None:
        nutrition = extract_nutrition({"Вес": "100 г", "Белки": "3 г"})
        self.assertIsNone(nutrition["protein_g"])

    def test_does_not_treat_saturated_fat_as_total_fat(self) -> None:
        nutrition = extract_nutrition(
            {},
            nutrition_text=(
                "Пищевая ценность на 100 г: белки 10 г, насыщенные жиры 2 г, "
                "углеводы 15 г, энергетическая ценность 136 ккал."
            ),
        )
        self.assertEqual(nutrition["protein_g"], 10.0)
        self.assertIsNone(nutrition["fat_g"])
        self.assertEqual(nutrition["carb_g"], 15.0)
        self.assertEqual(nutrition["kcal_per_100g"], 136.0)
        self.assertNotEqual(nutrition["confidence"], "confirmed")

    def test_does_not_treat_trans_fat_as_total_fat(self) -> None:
        nutrition = extract_nutrition(
            {},
            nutrition_text="Пищевая ценность на 100 г: транс-жиры 2 г.",
        )
        self.assertIsNone(nutrition["fat_g"])

    def test_does_not_borrow_per_serving_values_after_per_100g_header(self) -> None:
        nutrition = extract_nutrition(
            {},
            nutrition_text=(
                "Пищевая ценность на 100 г. На порцию: белки 1 г, жиры 2 г, "
                "углеводы 3 г, энергетическая ценность 34 ккал."
            ),
        )
        self.assertTrue(all(nutrition[field] is None for field in NUTRITION_FIELDS))
        self.assertEqual(nutrition["confidence"], "unknown")

    def test_reads_kcal_not_preceding_kilojoules(self) -> None:
        nutrition = extract_nutrition(
            {
                "Пищевая ценность": "на 100 г",
                "Энергетическая ценность": "250 кДж / 60 ккал",
            }
        )
        self.assertEqual(nutrition["kcal_per_100g"], 60.0)

    def test_rejects_a_basis_token_as_a_macro_value(self) -> None:
        nutrition = extract_nutrition(
            {
                "Пищевая ценность": "на 100 г",
                "Белки": "100 г: 3 г",
            }
        )
        self.assertIsNone(nutrition["protein_g"])

    def test_accepts_units_in_structured_table_labels(self) -> None:
        nutrition = extract_nutrition(
            {
                "Пищевая ценность": "на 100 г",
                "Белки, г": "3",
                "Жиры, г": "2,5",
                "Углеводы, г": "4,7",
                "Энергетическая ценность, ккал": "55",
            }
        )
        self.assertEqual([nutrition[field] for field in NUTRITION_FIELDS], [3.0, 2.5, 4.7, 55.0])
        self.assertEqual(nutrition["confidence"], "confirmed")

    def test_compact_product_has_explicit_quality_states(self) -> None:
        product = compact_product_from_page_data(
            {
                "name": "Тест",
                "composition": "Молоко, закваска.",
                "general_info": {
                    "Пищевая ценность": "на 100 г",
                    "Белки": "3 г",
                    "Жиры": "2,5 г",
                    "Углеводы": "4,7 г",
                    "Энергетическая ценность": "55 ккал",
                },
            },
            "https://kuper.ru/products/123-test",
        )
        self.assertEqual(product["external_id"], "123")
        self.assertEqual(product["quality"], {"composition": "present", "nutrition": "complete"})


if __name__ == "__main__":
    unittest.main()


class NutritionFactsListTests(unittest.TestCase):
    """The storefront renders nutrition as li.NutritionFacts_property rows.

    The browser script rebuilds that block as "Пищевая ценность на 100 г. Белки: 3.0 г. …"
    before handing it over. These tests pin that hand-off, because the block
    itself is in the DOM but hidden and the Python parser only accepts a text
    that names its own basis.
    """

    def test_parses_the_basis_and_pairs_emitted_for_the_nutrition_facts_list(self) -> None:
        nutrition = extract_nutrition(
            None,
            None,
            "Пищевая ценность на 100 г. Белки: 3.0 г. Жиры: 2.5 г. "
            "Углеводы: 4.7 г. Калорийность: 53.0 ккал",
        )
        self.assertEqual(nutrition["basis_g"], 100)
        self.assertEqual(nutrition["protein_g"], 3.0)
        self.assertEqual(nutrition["fat_g"], 2.5)
        self.assertEqual(nutrition["carb_g"], 4.7)
        self.assertEqual(nutrition["kcal_per_100g"], 53.0)
        self.assertEqual(nutrition["confidence"], "confirmed")

    def test_rejects_the_block_when_the_basis_is_missing(self) -> None:
        """The exact failure this fixes: values present, basis absent, all lost."""
        nutrition = extract_nutrition(
            None,
            None,
            "Пищевая ценность. Белки: 3.0 г. Жиры: 2.5 г. "
            "Углеводы: 4.7 г. Калорийность: 53.0 ккал",
        )
        self.assertIsNone(nutrition["protein_g"])
        self.assertEqual(nutrition["confidence"], "unknown")

    def test_keeps_partial_values_instead_of_inventing_them(self) -> None:
        nutrition = extract_nutrition(
            None,
            None,
            "Пищевая ценность на 100 г. Белки: 20.0 г. Жиры: 1.0 г. Калорийность: 90.0 ккал",
        )
        self.assertEqual(nutrition["protein_g"], 20.0)
        self.assertIsNone(nutrition["carb_g"])
        self.assertNotEqual(nutrition["confidence"], "confirmed")


class NutritionConflictAndPlausibilityTests(unittest.TestCase):
    def test_records_a_conflict_instead_of_keeping_the_first_source(self) -> None:
        nutrition = extract_nutrition(
            {
                "Пищевая ценность": "на 100 г",
                "Белки": "3 г",
                "Жиры": "2,5 г",
                "Углеводы": "4,7 г",
                "Энергетическая ценность": "55 ккал",
            },
            nutrition_text=(
                "Пищевая ценность на 100 г. Белки: 10 г. Жиры: 2,5 г. "
                "Углеводы: 4,7 г. Калорийность: 55 ккал"
            ),
        )
        self.assertIsNone(nutrition["protein_g"])
        self.assertNotIn("protein_g", nutrition["fields"])
        self.assertEqual(nutrition["fat_g"], 2.5)
        self.assertEqual(nutrition["confidence"], "conflict")
        sources = {row["source"] for row in nutrition["conflicts"]["protein_g"]}
        self.assertEqual(sources, {"general_info", "nutrition_text"})
        self.assertEqual({row["value"] for row in nutrition["conflicts"]["protein_g"]}, {3.0, 10.0})

    def test_keeps_agreeing_sources_without_a_conflict(self) -> None:
        nutrition = extract_nutrition(
            {
                "Пищевая ценность": "на 100 г",
                "Белки": "3 г",
                "Жиры": "2,5 г",
                "Углеводы": "4,7 г",
                "Энергетическая ценность": "55 ккал",
            },
            nutrition_text=(
                "Пищевая ценность на 100 г. Белки: 3 г. Жиры: 2,5 г. "
                "Углеводы: 4,7 г. Калорийность: 55 ккал"
            ),
        )
        self.assertEqual(nutrition["confidence"], "confirmed")
        self.assertEqual(nutrition["conflicts"], {})
        self.assertEqual(nutrition["protein_g"], 3.0)

    def test_quarantines_impossible_macro_mass(self) -> None:
        nutrition = extract_nutrition(
            {
                "Пищевая ценность": "на 100 г",
                "Белки": "40 г",
                "Жиры": "40 г",
                "Углеводы": "40 г",
                "Энергетическая ценность": "680 ккал",
            }
        )
        self.assertEqual(nutrition["confidence"], "conflict")
        self.assertIn("macro_sum_exceeds_100g", nutrition["warnings"])

    def test_quarantines_energy_below_the_macro_floor(self) -> None:
        nutrition = extract_nutrition(
            {
                "Пищевая ценность": "на 100 г",
                "Белки": "20 г",
                "Жиры": "20 г",
                "Углеводы": "5 г",
                "Энергетическая ценность": "50 ккал",
            }
        )
        self.assertEqual(nutrition["confidence"], "conflict")
        self.assertIn("energy_below_macro_floor", nutrition["warnings"])

    def test_quarantines_implausible_kcal(self) -> None:
        nutrition = extract_nutrition(
            {
                "Пищевая ценность": "на 100 г",
                "Белки": "1 г",
                "Жиры": "1 г",
                "Углеводы": "1 г",
                "Энергетическая ценность": "911 ккал",
            }
        )
        self.assertEqual(nutrition["confidence"], "conflict")
        self.assertIn("kcal_exceeds_plausible", nutrition["warnings"])

    def test_keeps_a_soft_kcal_mismatch_as_likely(self) -> None:
        nutrition = extract_nutrition(
            {
                "Пищевая ценность": "на 100 г",
                "Белки": "10 г",
                "Жиры": "10 г",
                "Углеводы": "10 г",
                "Энергетическая ценность": "260 ккал",
            }
        )
        self.assertEqual(nutrition["confidence"], "likely")
        self.assertIn("kcal_macro_mismatch", nutrition["warnings"])

    def test_does_not_treat_bare_100g_as_a_nutrition_basis(self) -> None:
        nutrition = extract_nutrition(
            {"Сахар": "100 г", "Белки": "3 г", "Жиры": "2 г", "Углеводы": "4 г", "Калорийность": "46 ккал"}
        )
        self.assertIsNone(nutrition["protein_g"])
        self.assertEqual(nutrition["confidence"], "unknown")

    def test_accepts_a_nutrition_header_without_na(self) -> None:
        nutrition = extract_nutrition(
            {},
            nutrition_text="Пищевая ценность 100 г: белки 10 г, жиры 4 г, углеводы 15 г, энергетическая ценность 136 ккал.",
        )
        self.assertEqual([nutrition[field] for field in NUTRITION_FIELDS], [10.0, 4.0, 15.0, 136.0])
        self.assertEqual(nutrition["confidence"], "confirmed")

    def test_compact_product_marks_conflict_quality(self) -> None:
        product = compact_product_from_page_data(
            {
                "name": "Тест",
                "composition": "Молоко.",
                "general_info": {
                    "Пищевая ценность": "на 100 г",
                    "Белки": "3 г",
                    "Жиры": "2,5 г",
                    "Углеводы": "4,7 г",
                    "Энергетическая ценность": "55 ккал",
                },
                "nutrition_text": (
                    "Пищевая ценность на 100 г. Белки: 10 г. Жиры: 2,5 г. "
                    "Углеводы: 4,7 г. Калорийность: 55 ккал"
                ),
            },
            "https://kuper.ru/products/123-test",
        )
        self.assertEqual(product["nutrition"]["confidence"], "conflict")
        self.assertEqual(product["quality"]["nutrition"], "conflict")
