from __future__ import annotations

import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


REPOSITORY_ROOT = Path(__file__).resolve().parents[2]
DIRECT_ENTRYPOINTS = (
    "pyaterochka/fetch_product.py",
    "pyaterochka/fetch_catalog.py",
    "Korotko/fetch_category.py",
    "Korotko/fetch_all.py",
    "Korotko/build_catalog.py",
    "Korotko/validate_export.py",
    "Korotko/backfill_nutrition.py",
    "Korotko/supervisor.py",
)
MODULE_ENTRYPOINTS = (
    "Korotko.fetch_category",
    "Korotko.fetch_all",
    "Korotko.build_catalog",
    "Korotko.validate_export",
    "Korotko.backfill_nutrition",
    "Korotko.supervisor",
)


class EntrypointSmokeTests(unittest.TestCase):
    def test_direct_entrypoints_show_help_outside_repository(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_cwd:
            for entrypoint in DIRECT_ENTRYPOINTS:
                with self.subTest(entrypoint=entrypoint):
                    completed = subprocess.run(
                        [sys.executable, str(REPOSITORY_ROOT / entrypoint), "--help"],
                        cwd=temporary_cwd,
                        capture_output=True,
                        text=True,
                        timeout=30,
                        check=False,
                    )
                    self.assertEqual(completed.returncode, 0, completed.stderr)
                    self.assertIn("usage:", completed.stdout.lower())

    def test_module_entrypoints_show_help_from_external_cwd_with_checkout_on_path(self) -> None:
        environment = os.environ.copy()
        existing_python_path = environment.get("PYTHONPATH")
        environment["PYTHONPATH"] = str(REPOSITORY_ROOT) + (
            os.pathsep + existing_python_path if existing_python_path else ""
        )

        with tempfile.TemporaryDirectory() as temporary_cwd:
            for module in MODULE_ENTRYPOINTS:
                with self.subTest(module=module):
                    completed = subprocess.run(
                        [sys.executable, "-m", module, "--help"],
                        cwd=temporary_cwd,
                        env=environment,
                        capture_output=True,
                        text=True,
                        timeout=30,
                        check=False,
                    )
                    self.assertEqual(completed.returncode, 0, completed.stderr)
                    self.assertIn("usage:", completed.stdout.lower())


if __name__ == "__main__":
    unittest.main()
