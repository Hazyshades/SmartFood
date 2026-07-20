from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

from Korotko.build_catalog import inspect_output
from Korotko.fetch_category import resolve_status
from Korotko.supervisor import catalog_complete


class ExportGuardTests(unittest.TestCase):
    def test_listing_limits_and_stalls_never_become_done(self) -> None:
        args = SimpleNamespace(allow_stalled_listing=True, allow_empty_category=False)
        for reason in ("limit_reached", "scroll_limit_reached", "historical_seed", "stalled"):
            status, _error = resolve_status(
                {
                    "quality": {
                        "failed_products_count": 0,
                        "missing_product_details_count": 0,
                        "listing_complete": False,
                        "listing_stop_reason": reason,
                        "items_count": 1,
                    }
                },
                args,
            )
            self.assertEqual(status, "partial", reason)

    def test_catalog_requires_verified_v21_output(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            path = Path(temp_dir) / "category.json"
            path.write_text(
                json.dumps(
                    {
                        "source": {"extractor_version": "2.0"},
                        "listing": {"complete": True},
                        "items": [{"product_url": "https://kuper.ru/products/1"}],
                        "products": [{"product_url": "https://kuper.ru/products/1"}],
                    }
                ),
                encoding="utf-8",
            )
            status, error, _quality = inspect_output(path)
            self.assertEqual(status, "partial")
            self.assertIn("2.1", error or "")

    def test_supervisor_does_not_trust_a_legacy_summary(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            path = Path(temp_dir) / "catalog.json"
            path.write_text(
                json.dumps(
                    {
                        "source": {"schema_version": 2},
                        "summary": {"total": 1, "error": 1},
                        "categories": [{"status": "error"}],
                    }
                ),
                encoding="utf-8",
            )
            self.assertFalse(catalog_complete(path))

    def test_empty_export_fails_strict_validation(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            result = subprocess.run(
                [
                    sys.executable,
                    "-B",
                    "-m",
                    "Korotko.validate_export",
                    "--out-dir",
                    temp_dir,
                    "--output",
                    str(Path(temp_dir) / "report.json"),
                    "--catalog",
                    "",
                    "--strict",
                ],
                cwd=Path(__file__).resolve().parents[2],
                check=False,
                capture_output=True,
                text=True,
            )
            self.assertEqual(result.returncode, 3, result.stdout + result.stderr)


if __name__ == "__main__":
    unittest.main()
