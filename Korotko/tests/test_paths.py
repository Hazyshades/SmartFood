from __future__ import annotations

import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from pyaterochka.fetch_product import DEFAULT_OUTPUT, parse_args, resolve_runtime_paths
from pyaterochka.fetch_catalog import (
    CHECKPOINT_FILE_NAME,
    DEFAULT_OUTPUT_DIR as CATALOG_DEFAULT_OUTPUT_DIR,
    parse_args as parse_catalog_args,
    resolve_runtime_paths as resolve_catalog_runtime_paths,
)
from smartfood_paths import (
    DATA_ROOT_ENV,
    EDGE_EXECUTABLE_ENV,
    default_browser_profile,
    find_browser_executable,
    repository_root,
    resolve_data_path,
    resolve_data_root,
    user_runtime_dir,
)


class SmartFoodPathTests(unittest.TestCase):
    def test_explicit_data_root_overrides_environment(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            base = Path(temp_dir)
            explicit_root = base / "explicit"
            environment_root = base / "environment"
            environment = {DATA_ROOT_ENV: str(environment_root)}

            self.assertEqual(
                resolve_data_root(explicit_root, environ=environment),
                explicit_root.resolve(),
            )
            self.assertEqual(
                resolve_data_root(environ=environment),
                environment_root.resolve(),
            )

    def test_repository_fallback_and_relative_paths_ignore_cwd(self) -> None:
        expected_root = repository_root()
        expected_path = expected_root / "pyaterochka" / "product_result.json"
        original_cwd = Path.cwd()
        with tempfile.TemporaryDirectory() as temp_dir:
            os.chdir(temp_dir)
            try:
                self.assertEqual(resolve_data_root(environ={}), expected_root)
                self.assertEqual(
                    resolve_data_path("pyaterochka/product_result.json", expected_root),
                    expected_path,
                )
            finally:
                os.chdir(original_cwd)

    def test_relative_data_path_cannot_escape_data_root(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            with self.assertRaisesRegex(ValueError, "escapes"):
                resolve_data_path("../outside.json", Path(temp_dir))

    def test_runtime_and_browser_profile_use_user_locations(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            local_app_data = Path(temp_dir) / "local-app-data"
            environment = {"LOCALAPPDATA": str(local_app_data)}
            runtime = user_runtime_dir("pyaterochka", environ=environment)
            profile = default_browser_profile("pyaterochka", environ=environment)

            self.assertEqual(runtime, local_app_data.resolve() / "SmartFood" / "pyaterochka")
            self.assertEqual(profile, runtime / "browser-profile")
            self.assertFalse(profile.exists(), "Path resolution must not create browser state")
            with self.assertRaises(ValueError):
                profile.relative_to(repository_root())

    def test_browser_executable_override_precedence(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            explicit = root / "explicit-edge.exe"
            configured = root / "configured-edge.exe"
            environment = {EDGE_EXECUTABLE_ENV: str(configured), "PATH": ""}

            self.assertEqual(find_browser_executable(str(explicit), environ=environment), explicit.resolve())
            self.assertEqual(find_browser_executable(environ=environment), configured.resolve())


class PyaterochkaPathTests(unittest.TestCase):
    def test_default_output_uses_selected_data_root(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            data_root = Path(temp_dir) / "data"
            with patch.dict(os.environ, {DATA_ROOT_ENV: str(data_root)}):
                args = parse_args(["--plu", "3403476"])
                output_path, _profile_path = resolve_runtime_paths(args)

            self.assertEqual(output_path, data_root.resolve() / DEFAULT_OUTPUT)

    def test_explicit_relative_output_is_under_data_root(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            data_root = Path(temp_dir) / "data"
            profile = Path(temp_dir) / "profile"
            args = parse_args(
                [
                    "--plu",
                    "3403476",
                    "--data-root",
                    str(data_root),
                    "--output",
                    "experiments/product.json",
                    "--profile-dir",
                    str(profile),
                ]
            )
            output_path, profile_path = resolve_runtime_paths(args)

            self.assertEqual(output_path, data_root.resolve() / "experiments" / "product.json")
            self.assertEqual(profile_path, profile.resolve())



class PyaterochkaCatalogPathTests(unittest.TestCase):
    def test_default_catalog_output_and_checkpoint_use_portable_roots(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            data_root = Path(temp_dir) / "data"
            local_app_data = Path(temp_dir) / "local-app-data"
            with patch.dict(
                os.environ,
                {
                    DATA_ROOT_ENV: str(data_root),
                    "LOCALAPPDATA": str(local_app_data),
                },
            ):
                args = parse_catalog_args(["--sap-code", "35XY"])
                output_dir, _profile_path, checkpoint_path = resolve_catalog_runtime_paths(args)

            self.assertEqual(output_dir, data_root.resolve() / CATALOG_DEFAULT_OUTPUT_DIR)
            self.assertEqual(
                checkpoint_path,
                local_app_data.resolve() / "SmartFood" / "pyaterochka" / CHECKPOINT_FILE_NAME,
            )
            with self.assertRaises(ValueError):
                checkpoint_path.relative_to(repository_root())

    def test_catalog_default_output_is_out_directory(self) -> None:
        self.assertEqual(CATALOG_DEFAULT_OUTPUT_DIR, Path("pyaterochka") / "out")


if __name__ == "__main__":
    unittest.main()
