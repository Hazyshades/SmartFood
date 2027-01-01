from __future__ import annotations

import sys
import unittest

from Korotko.page_extract import EXTRACT_KOROTKO_JS, compact_product_from_page_data


def _facts_block(protein: str, fat: str, carb: str, kcal: str) -> str:
    rows = (
        ("Белки", protein),
        ("Жиры", fat),
        ("Углеводы", carb),
        ("Калорийность", kcal),
    )
    items = "".join(
        (
            '<div class="NutritionFacts_property">'
            f'<span class="NutritionFacts_propertyName">{label}</span>'
            f'<span class="NutritionFacts_propertyValue">{value}</span>'
            "</div>"
        )
        for label, value in rows
    )
    return (
        '<div class="NutritionFacts_root">'
        '<div class="NutritionFacts_title">Пищевая ценность на 100 г</div>'
        f"{items}</div>"
    )


class OfflineNutritionPageTests(unittest.IsolatedAsyncioTestCase):
    async def _extract(self, html: str, url: str = "https://kuper.ru/products/123-test") -> dict:
        from playwright.async_api import async_playwright

        async with async_playwright() as pw:
            browser = await pw.chromium.launch(channel="msedge" if sys.platform == "win32" else None)
            try:
                page = await browser.new_page()
                await page.route("**/*", lambda route: route.fulfill(content_type="text/html", body=html))
                await page.goto(url)
                data = await page.evaluate(EXTRACT_KOROTKO_JS)
            finally:
                await browser.close()
        return compact_product_from_page_data(data, url)

    async def test_nutrition_stays_on_the_current_product(self) -> None:
        html = f"""
        <meta charset="utf-8">
        <main>
          <section data-product-id="123">
            <h1>Творог 5%</h1>
            {_facts_block("16 г", "5 г", "3 г", "121 ккал")}
          </section>
        </main>
        <aside class="recommendations">
          <section data-product-id="456">
            <h2>Похожие товары</h2>
            {_facts_block("1 г", "1 г", "1 г", "17 ккал")}
          </section>
        </aside>
        """
        product = await self._extract(html)
        nutrition = product["nutrition"]
        self.assertEqual(
            [nutrition[field] for field in ("protein_g", "fat_g", "carb_g", "kcal_per_100g")],
            [16.0, 5.0, 3.0, 121.0],
        )
        self.assertEqual(nutrition["confidence"], "confirmed")
        self.assertEqual(product["quality"]["nutrition"], "complete")

    async def test_conflicting_table_and_nutrition_block_are_recorded(self) -> None:
        html = f"""
        <meta charset="utf-8">
        <script type="application/ld+json">
        {{"@type":"Product","sku":"123","name":"Творог 5%","url":"https://kuper.ru/products/123-test",
          "additionalProperty":[
            {{"name":"Пищевая ценность","value":"на 100 г"}},
            {{"name":"Белки","value":"3 г"}},
            {{"name":"Жиры","value":"5 г"}},
            {{"name":"Углеводы","value":"3 г"}},
            {{"name":"Калорийность","value":"121 ккал"}}
          ]}}
        </script>
        <main>
          <section data-product-id="123">
            <h1>Творог 5%</h1>
            {_facts_block("16 г", "5 г", "3 г", "121 ккал")}
          </section>
        </main>
        """
        product = await self._extract(html)
        nutrition = product["nutrition"]
        self.assertEqual(nutrition["confidence"], "conflict")
        self.assertIsNone(nutrition["protein_g"])
        self.assertIn("protein_g", nutrition["conflicts"])
        self.assertEqual(product["quality"]["nutrition"], "conflict")

    async def test_implausible_page_values_are_conflict(self) -> None:
        html = f"""
        <meta charset="utf-8">
        <main>
          <section data-product-id="123">
            <h1>Смесь</h1>
            {_facts_block("40 г", "40 г", "40 г", "100 ккал")}
          </section>
        </main>
        """
        product = await self._extract(html)
        self.assertEqual(product["nutrition"]["confidence"], "conflict")
        self.assertEqual(product["quality"]["nutrition"], "conflict")
        self.assertIn("macro_sum_exceeds_100g", product["nutrition"]["warnings"])
