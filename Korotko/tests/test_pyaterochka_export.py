"""Guards for the Pyaterochka export: manifest honesty and resume context."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from Korotko.build_catalog import inspect_output
from pyaterochka.fetch_catalog import count_export_on_disk, write_manifest


def write_batch(root: Path, slug: str, product_count: int) -> None:
    category_dir = root / slug
    category_dir.mkdir(parents=True, exist_ok=True)
    batch = {"source": "5ka-catalog-export", "products": [{"plu": str(i)} for i in range(product_count)]}
    (category_dir / "batch-001.json").write_text(json.dumps(batch), encoding="utf-8")


class ManifestTests(unittest.TestCase):
    def test_manifest_reports_the_export_not_just_the_run(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            write_batch(root, "molochnye-produkty", 3)
            write_batch(root, "bakaleja", 2)

            self.assertEqual(count_export_on_disk(root), (5, 2))

            # A resume where every category is skipped writes zero for the run…
            write_manifest(
                root,
                sap_code="0000",
                city_id="moscow",
                product_count=0,
                category_count=0,
                failed_category_count=0,
            )
            manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))

            # …but the export itself is still described accurately.
            self.assertEqual(manifest["productCount"], 5)
            self.assertEqual(manifest["categoryCount"], 2)
            self.assertEqual(manifest["writtenThisRun"], {"productCount": 0, "categoryCount": 0})

    def test_manifest_records_failed_categories(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            write_manifest(
                root,
                sap_code="0000",
                city_id="moscow",
                product_count=0,
                category_count=0,
                failed_category_count=3,
            )
            manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))
            self.assertEqual(manifest["failedCategoryCount"], 3)

    def test_unreadable_batch_does_not_inflate_the_category_count(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            broken = root / "slomannyy"
            broken.mkdir()
            (broken / "batch-001.json").write_text("{not json", encoding="utf-8")

            products, categories = count_export_on_disk(root)
            self.assertEqual(products, 0)
            self.assertEqual(categories, 1)
    def test_payload_cannot_override_computed_counts(self) -> None:
        payload = {
            "source": {"extractor_version": "2.1"},
            "listing": {"complete": True},
            "items": [{"product_url": "https://5ka.ru/p/1"}],
            "products": [{"product_url": "https://5ka.ru/p/1", "composition": "мука"}],
            "quality": {"items_count": 999, "products_count": 999},
        }
        with tempfile.TemporaryDirectory() as temp_dir:
            path = Path(temp_dir) / "category.json"
            path.write_text(json.dumps(payload), encoding="utf-8")
            _status, _error, quality = inspect_output(path)

        self.assertEqual(quality["items_count"], 1)
        self.assertEqual(quality["products_count"], 1)
        self.assertEqual(quality["reported_by_export"]["items_count"], 999)


if __name__ == "__main__":
    unittest.main()
