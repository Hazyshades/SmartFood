"""Собрать проверяемый каталог задач для единственного Korotko-контура."""

from __future__ import annotations

import argparse
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from Korotko.io_utils import read_json, write_json_atomic
from Korotko.nutrition import NUTRITION_FIELDS
from Korotko.page_extract import PRODUCT_RECORD_VERSION


def repo_root(value: str) -> Path:
    return Path(value).resolve() if value.strip() else Path(__file__).resolve().parent.parent


def iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def catalog_path_value(path: Path, workspace: Path) -> str:
    try:
        return path.relative_to(workspace).as_posix()
    except ValueError:
        return str(path)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Собрать Korotko/catalog.json из перемещённого historical manifest.")
    parser.add_argument("--workspace", default="", help="Корень репозитория.")
    parser.add_argument("--manifest", default="kuper/data/section_jobs/manifest.json")
    parser.add_argument("--out-catalog", default="Korotko/catalog.json")
    parser.add_argument("--out-dir", default="Korotko/out", help="Корень текущих результатов.")
    return parser.parse_args()


def resolve_historical_path(workspace: Path, raw_path: str) -> Path | None:
    """Находит moved kuper/data путь, не оживляя старые root-директории."""
    direct = Path(raw_path).expanduser()
    if direct.is_absolute() and direct.exists():
        return direct.resolve()
    normalized = raw_path.replace("\\", "/").lstrip("/")
    candidates = [workspace / normalized]
    if normalized.startswith("kuper_section_jobs/"):
        candidates.append(workspace / "kuper" / "data" / "section_jobs" / normalized.removeprefix("kuper_section_jobs/"))
    if normalized.startswith("kuper_") and normalized.endswith("_section_details"):
        candidates.append(
            workspace / "kuper" / "data" / "section_details" / normalized.removeprefix("kuper_")
        )
    for candidate in candidates:
        if candidate.exists():
            return candidate.resolve()
    return None


def legacy_item_candidates(workspace: Path, job: dict[str, Any], category_slug: str) -> list[Path]:
    dirs = [str(job.get("output_dir") or "")]
    aliases = job.get("aliases") if isinstance(job.get("aliases"), dict) else {}
    dirs.extend(str(value) for value in aliases.get("output_dir") or [])
    result: list[Path] = []
    for raw_dir in dirs:
        if not raw_dir:
            continue
        directory = resolve_historical_path(workspace, raw_dir)
        if directory:
            result.append(directory / f"{category_slug}.json")
    return result


def inspect_output(path: Path) -> tuple[str, str | None, dict[str, Any]]:
    """Возвращает status, error и небольшой quality summary существующего output."""
    if not path.is_file():
        return "pending", None, {}
    try:
        payload = read_json(path)
    except Exception as exc:
        return "error", f"Invalid JSON: {exc!r}"[:500], {}
    if not isinstance(payload, dict):
        return "error", "Output root is not an object", {}
    items = payload.get("items") if isinstance(payload.get("items"), list) else []
    products = payload.get("products") if isinstance(payload.get("products"), list) else []
    provided = payload.get("quality") if isinstance(payload.get("quality"), dict) else {}
    quality = {
        "items_count": len(items),
        "products_count": len(products),
        "composition_present_count": sum(bool(product.get("composition")) for product in products if isinstance(product, dict)),
        "nutrition_complete_count": sum(
            isinstance(product, dict)
            and isinstance(product.get("nutrition"), dict)
            and product["nutrition"].get("basis_g") == 100
            and product["nutrition"].get("confidence") == "confirmed"
            and all(product["nutrition"].get(field) is not None for field in NUTRITION_FIELDS)
            for product in products
        ),
        **provided,
    }
    if not items:
        return "partial", "Output has no listing items; verify the category", quality
    if len(products) < len(items):
        return "partial", f"Only {len(products)}/{len(items)} product details exported", quality
    source = payload.get("source") if isinstance(payload.get("source"), dict) else {}
    if source.get("extractor_version") != PRODUCT_RECORD_VERSION:
        return "partial", f"Export is not {PRODUCT_RECORD_VERSION} with identity provenance; re-export required", quality
    listing = payload.get("listing") if isinstance(payload.get("listing"), dict) else {}
    if listing.get("complete") is not True:
        return "partial", "Listing completeness is unverified", quality
    for product in products:
        if not isinstance(product, dict):
            return "partial", "Invalid product record", quality
        expected = str(product.get("external_id") or "")
        observed_match = re.search(r"/products/(\d+)", str(product.get("observed_page_url") or ""))
        url_match = re.search(r"/products/(\d+)", str(product.get("product_url") or ""))
        if (
            not expected
            or not url_match
            or not observed_match
            or expected != url_match.group(1)
            or expected != observed_match.group(1)
        ):
            return "partial", "Product identity provenance is missing or mismatched", quality
    return "done", None, quality


def previous_rows(catalog_path: Path) -> dict[tuple[str, str], dict[str, Any]]:
    if not catalog_path.is_file():
        return {}
    try:
        payload = read_json(catalog_path)
    except Exception:
        return {}
    rows = payload.get("categories") if isinstance(payload, dict) else None
    return {
        (str(row.get("section_slug")), str(row.get("category_slug"))): row
        for row in rows or []
        if isinstance(row, dict) and row.get("section_slug") and row.get("category_slug")
    }


def main() -> None:
    args = parse_args()
    workspace = repo_root(args.workspace)
    manifest_path = (workspace / args.manifest).resolve() if not Path(args.manifest).is_absolute() else Path(args.manifest).resolve()
    catalog_path = (workspace / args.out_catalog).resolve() if not Path(args.out_catalog).is_absolute() else Path(args.out_catalog).resolve()
    output_root = (workspace / args.out_dir).resolve() if not Path(args.out_dir).is_absolute() else Path(args.out_dir).resolve()
    manifest = read_json(manifest_path)
    jobs = manifest.get("jobs") if isinstance(manifest, dict) else None
    if not isinstance(jobs, list):
        raise ValueError(f"manifest jobs missing: {manifest_path}")

    old_by_key = previous_rows(catalog_path)
    rows: list[dict[str, Any]] = []
    for job in jobs:
        if not isinstance(job, dict):
            continue
        section_slug = str(job.get("section_slug") or "").strip()
        section_name = str(job.get("section_name") or "").strip()
        categories_path = resolve_historical_path(workspace, str(job.get("categories_file") or ""))
        if not section_slug:
            raise ValueError(f"manifest job has no section_slug: {job!r}")
        if not categories_path or not categories_path.is_file():
            raise FileNotFoundError(f"categories_file is missing for section {section_slug}")
        categories = read_json(categories_path)
        if not isinstance(categories, list):
            raise ValueError(f"categories_file is not a list for section {section_slug}: {categories_path}")
        for category in categories:
            if not isinstance(category, dict) or not category.get("slug"):
                continue
            slug = str(category["slug"])
            output_file = (Path(args.out_dir) / section_slug / f"{slug}.json").as_posix()
            output_path = output_root / section_slug / f"{slug}.json"
            status, error, quality = inspect_output(output_path)
            old = old_by_key.get((section_slug, slug), {})
            if status == "pending" and old.get("status") == "error":
                status = "error"
                error = str(old.get("error") or "Previous export failed")
            legacy_item = next((path for path in legacy_item_candidates(workspace, job, slug) if path.is_file()), None)
            rows.append(
                {
                    "section_slug": section_slug,
                    "section_name": section_name,
                    "category_slug": slug,
                    "category_name": str(category.get("name") or "").strip(),
                    "category_url": f"https://kuper.ru/categories/{slug}",
                    "output_file": output_file,
                    "legacy_items_file": catalog_path_value(legacy_item, workspace) if legacy_item else None,
                    "status": status,
                    "error": error or (old.get("error") if status == "error" else None),
                    "fetched_at": old.get("fetched_at") if status == "done" else None,
                    "updated_at": iso_now(),
                    "products_count": quality.get("products_count", 0),
                    "quality": quality,
                }
            )

    counts = {name: sum(row["status"] == name for row in rows) for name in ("done", "pending", "partial", "error")}
    payload = {
        "source": {
            "retailer": "kuper",
            "built_at": iso_now(),
            "manifest": catalog_path_value(manifest_path, workspace),
            "schema_version": 2,
        },
        "summary": {
            "total": len(rows),
            **counts,
            "incomplete": counts["pending"] + counts["partial"] + counts["error"],
            "updated_at": iso_now(),
        },
        "categories": rows,
    }
    write_json_atomic(catalog_path, payload)
    print(f"Categories: {len(rows)}")
    print(f"Catalog: {catalog_path}")
    print("Summary: " + " ".join(f"{key}={value}" for key, value in payload["summary"].items() if isinstance(value, int)))


if __name__ == "__main__":
    main()
