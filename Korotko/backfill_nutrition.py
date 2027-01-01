"""Безопасно пересчитать nutrition в уже сохранённых Korotko JSON."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from smartfood_paths import resolve_data_path, resolve_data_root

from Korotko.io_utils import read_json, write_json_atomic
from Korotko.nutrition import NUTRITION_FIELDS, extract_nutrition


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Пересчитать только доказанные КБЖУ на 100 г.")
    parser.add_argument("--workspace", default="", help="Корень данных (совместимо с Korotko entrypoints).")
    parser.add_argument("--out-dir", default="Korotko/out")
    parser.add_argument("--write", action="store_true", help="Применить изменения. По умолчанию только отчёт.")
    parser.add_argument("--dry-run", action="store_true", help="Совместимый псевдоним режима по умолчанию.")
    return parser.parse_args()


def has_any_nutrition(nutrition: dict) -> bool:
    return any(nutrition.get(field) is not None for field in NUTRITION_FIELDS)


def nutrition_status(nutrition: dict) -> str:
    if nutrition.get("confidence") == "conflict":
        return "conflict"
    count = sum(nutrition.get(field) is not None for field in NUTRITION_FIELDS)
    if count == len(NUTRITION_FIELDS) and nutrition.get("confidence") == "confirmed":
        return "complete"
    return "partial" if count else "missing"


def refresh_payload_quality(payload: dict, products: list[dict]) -> None:
    quality = payload.get("quality")
    if not isinstance(quality, dict):
        return
    states = [
        product.get("quality", {}).get("nutrition")
        for product in products
        if isinstance(product.get("quality"), dict)
    ]
    quality.update(
        {
            "products_count": len(products),
            "composition_present_count": sum(bool(product.get("composition")) for product in products),
            "nutrition_complete_count": states.count("complete"),
            "nutrition_partial_count": states.count("partial"),
            "nutrition_missing_count": states.count("missing"),
            "nutrition_conflict_count": states.count("conflict"),
        }
    )


def main() -> None:
    args = parse_args()
    data_root = resolve_data_root(args.workspace)
    root = resolve_data_path(args.out_dir, data_root)
    files = sorted(root.rglob("*.json"))
    changed_files = changed_products = with_nutrition = total = 0
    for path in files:
        try:
            payload = read_json(path)
        except Exception:
            continue
        products = payload.get("products") if isinstance(payload, dict) else None
        if not isinstance(products, list):
            continue
        file_changed = False
        for product in products:
            if not isinstance(product, dict):
                continue
            total += 1
            corrected = extract_nutrition(
                product.get("general_info") if isinstance(product.get("general_info"), dict) else {},
                product.get("description") if isinstance(product.get("description"), str) else None,
                product.get("nutrition_text") if isinstance(product.get("nutrition_text"), str) else None,
            )
            if has_any_nutrition(corrected):
                with_nutrition += 1
            if product.get("nutrition") != corrected:
                product["nutrition"] = corrected
                if isinstance(product.get("quality"), dict):
                    product["quality"]["nutrition"] = nutrition_status(corrected)
                changed_products += 1
                file_changed = True
        if file_changed:
            refresh_payload_quality(payload, [product for product in products if isinstance(product, dict)])
            changed_files += 1
            if args.write and not args.dry_run:
                write_json_atomic(path, payload)

    mode = "written" if args.write and not args.dry_run else "dry-run"
    print(f"Mode: {mode}")
    print(f"Files scanned: {len(files)}")
    print(f"Files that would change: {changed_files}")
    print(f"Products total: {total}")
    print(f"Products that would change: {changed_products}")
    print(f"Products with evidence-based nutrition: {with_nutrition}")
    if args.write and not args.dry_run:
        print("Note: this is parse-only. It does not promote legacy files to extractor version 2.1; re-export is still required.")


if __name__ == "__main__":
    main()
