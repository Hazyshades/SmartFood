"""Backfill normalized nutrition fields in Korotko output JSON files."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from page_extract import _extract_nutrition


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Backfill nutrition for Korotko/out JSON files.")
    p.add_argument(
        "--out-dir",
        default="Korotko/out",
        help="Directory with Korotko category JSON files.",
    )
    p.add_argument(
        "--dry-run",
        action="store_true",
        help="Only print stats, do not write files.",
    )
    return p.parse_args()


def has_any_nutrition(nutrition: dict) -> bool:
    return any(nutrition.get(k) is not None for k in ("protein_g", "fat_g", "carb_g", "kcal_per_100g"))


def main() -> None:
    args = parse_args()
    root = Path(args.out_dir).resolve()
    files = sorted(root.rglob("*.json"))
    changed_files = 0
    changed_products = 0
    with_nutrition = 0
    total_products = 0

    for path in files:
        try:
            payload = json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            continue
        products = payload.get("products")
        if not isinstance(products, list):
            continue
        file_changed = False
        for p in products:
            if not isinstance(p, dict):
                continue
            total_products += 1
            general_info = p.get("general_info")
            if not isinstance(general_info, dict):
                general_info = {}
            description = p.get("description")
            description_str = description if isinstance(description, str) else None
            nutrition = _extract_nutrition(general_info, description_str)
            if has_any_nutrition(nutrition):
                with_nutrition += 1
            if p.get("nutrition") != nutrition:
                p["nutrition"] = nutrition
                changed_products += 1
                file_changed = True
        if file_changed:
            changed_files += 1
            if not args.dry_run:
                path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"Files scanned: {len(files)}")
    print(f"Files changed: {changed_files}")
    print(f"Products total: {total_products}")
    print(f"Products updated: {changed_products}")
    print(f"Products with any nutrition: {with_nutrition}")


if __name__ == "__main__":
    main()

