# -*- coding: utf-8 -*-
"""Backfill normalized nutrition fields in Korotko/out JSON exports."""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path
from typing import Any


NUMBER_RE = r"(\d+(?:[,.]\d+)?)"


def main() -> None:
    parser = argparse.ArgumentParser(description="Backfill Korotko nutrition fields.")
    parser.add_argument("root", nargs="?", default=str(Path(__file__).resolve().parent / "out"))
    args = parser.parse_args()

    root = Path(args.root)
    files = sorted(root.rglob("*.json"))
    product_count = 0
    updated_count = 0
    with_nutrition_count = 0

    for file_path in files:
        data = json.loads(file_path.read_text(encoding="utf-8"))
        changed = False
        products = data.get("products")
        if not isinstance(products, list):
            continue

        for product in products:
            if not isinstance(product, dict):
                continue
            product_count += 1
            nutrition = extract_nutrition(product)
            if has_any_value(nutrition):
                with_nutrition_count += 1
                if product.get("nutrition") != nutrition:
                    product["nutrition"] = nutrition
                    updated_count += 1
                    changed = True
            elif "nutrition" in product:
                del product["nutrition"]
                updated_count += 1
                changed = True

        if changed:
            file_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(
        json.dumps(
            {
                "files": len(files),
                "products": product_count,
                "with_nutrition": with_nutrition_count,
                "updated": updated_count,
            },
            ensure_ascii=False,
            indent=2,
        )
    )


def extract_nutrition(product: dict[str, Any]) -> dict[str, float | None]:
    nutrition = {
        "protein_g": None,
        "fat_g": None,
        "carb_g": None,
        "kcal_per_100g": None,
    }

    general_info = product.get("general_info")
    if isinstance(general_info, dict):
        fill_from_general_info(nutrition, general_info)

    description = product.get("description")
    if isinstance(description, str):
        fill_from_description(nutrition, description)

    return nutrition


def fill_from_general_info(nutrition: dict[str, float | None], general_info: dict[str, Any]) -> None:
    for raw_key, raw_value in general_info.items():
        key = normalize(raw_key)
        value = parse_number(raw_value)
        if value is None:
            continue

        if nutrition["protein_g"] is None and any(marker in key for marker in ("белк", "белок", "protein")):
            if "порци" not in key and "аннотац" not in key:
                nutrition["protein_g"] = value
        elif nutrition["fat_g"] is None and any(marker in key for marker in ("жир", "fat")):
            if "порци" not in key and "аннотац" not in key:
                nutrition["fat_g"] = value
        elif nutrition["carb_g"] is None and any(marker in key for marker in ("углев", "carb")):
            if "порци" not in key and "аннотац" not in key:
                nutrition["carb_g"] = value
        elif nutrition["kcal_per_100g"] is None and any(marker in key for marker in ("ккал", "калор", "энерг")):
            if "порци" not in key:
                nutrition["kcal_per_100g"] = value


def fill_from_description(nutrition: dict[str, float | None], description: str) -> None:
    text = normalize(description)
    if not text:
        return

    if nutrition["protein_g"] is None:
        nutrition["protein_g"] = read_macro(text, ("белки", "белка", "белков", "белок", "protein"))
    if nutrition["fat_g"] is None:
        nutrition["fat_g"] = read_macro(text, ("жиры", "жира", "жиров", "жир", "fat"))
    if nutrition["carb_g"] is None:
        nutrition["carb_g"] = read_macro(text, ("углеводы", "углевода", "углеводов", "carbs", "carbohydrates"))
    if nutrition["kcal_per_100g"] is None:
        nutrition["kcal_per_100g"] = read_kcal(text)


def read_macro(text: str, labels: tuple[str, ...]) -> float | None:
    for label in labels:
        label_pattern = as_word(label)
        match = re.search(rf"{label_pattern}[\s:;,.\u2013\u2014-]{{0,12}}{NUMBER_RE}\s*(?:г|g)\b", text, re.IGNORECASE)
        if match:
            return checked_macro_value(match.group(1))

        match = re.search(rf"{NUMBER_RE}\s*(?:г|g)\s*{label_pattern}", text, re.IGNORECASE)
        if match:
            return checked_macro_value(match.group(1))
    return None


def read_kcal(text: str) -> float | None:
    match = re.search(rf"{NUMBER_RE}\s*(?:ккал|kcal)\b", text, re.IGNORECASE)
    if match:
        return checked_kcal_value(match.group(1))

    match = re.search(rf"(?:калорийность|энергетическая ценность)[\s:;,.\u2013\u2014-]{{0,20}}{NUMBER_RE}\s*(?:ккал|kcal)?", text, re.IGNORECASE)
    if match:
        return checked_kcal_value(match.group(1))
    return None


def parse_number(value: Any) -> float | None:
    return to_float(str(value)) if value is not None else None


def to_float(value: str) -> float | None:
    match = re.search(NUMBER_RE, value.replace("\u00a0", " "))
    if not match:
        return None
    number = float(match.group(1).replace(",", "."))
    return int(number) if number.is_integer() else number


def checked_macro_value(value: str) -> float | None:
    number = to_float(value)
    return number if number is not None and 0 <= number <= 100 else None


def checked_kcal_value(value: str) -> float | None:
    number = to_float(value)
    return number if number is not None and 0 <= number <= 1200 else None


def as_word(label: str) -> str:
    letters = "A-Za-zА-Яа-яЁё"
    return rf"(?<![{letters}]){re.escape(label)}(?![{letters}])"


def normalize(value: Any) -> str:
    return re.sub(r"\s+", " ", str(value or "").replace("\u00a0", " ")).strip().lower()


def has_any_value(nutrition: dict[str, float | None]) -> bool:
    return any(value is not None for value in nutrition.values())


if __name__ == "__main__":
    main()
