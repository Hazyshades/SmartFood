"""Проверка полноты и пригодности Korotko/out для health-логики приложения."""

from __future__ import annotations

import argparse
import sys
from collections import Counter
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from smartfood_paths import resolve_data_path, resolve_data_root

from Korotko.io_utils import read_json, write_json_atomic
from Korotko.nutrition import NUTRITION_FIELDS


PLACEHOLDER_NAMES = {"ничего не нашлось", "товаров не найдено", ""}
# `korotko` is the legacy v1 dump: it has no identity provenance and must not
# pass a health-readiness check even under a v2 category header.
PRODUCT_RECORD_MODES = {"korotko-v2"}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Проверить Korotko/out перед ingest и health-анализом.")
    parser.add_argument("--workspace", default="", help="Корень данных (совместимо с Korotko entrypoints).")
    parser.add_argument("--out-dir", default="Korotko/out")
    parser.add_argument("--output", default="Korotko/export-report.json")
    parser.add_argument("--catalog", default="Korotko/catalog.json", help="Пустая строка отключает сверку с каталогом.")
    parser.add_argument("--max-queue", type=int, default=1_000)
    parser.add_argument("--strict", action="store_true", help="Вернуть ненулевой код, если выгрузка неполна.")
    return parser.parse_args()


def external_id(product: dict[str, Any]) -> str | None:
    value = product.get("external_id")
    if value is not None and str(value).isdigit():
        return str(value)
    import re

    match = re.search(r"/products/(\d+)", str(product.get("product_url") or ""))
    return match.group(1) if match else None


def url_product_id(value: object) -> str | None:
    import re

    match = re.search(r"/products/(\d+)", str(value or ""))
    return match.group(1) if match else None


def nutrition_field_is_provenanced(nutrition: dict[str, Any], field: str) -> bool:
    value = nutrition.get(field)
    evidence = nutrition.get("fields") if isinstance(nutrition.get("fields"), dict) else {}
    row = evidence.get(field) if isinstance(evidence.get(field), dict) else {}
    if value is None:
        return False
    if row.get("source") not in {"general_info", "nutrition_text", "description"}:
        return False
    if row.get("confidence") != "confirmed" or not str(row.get("raw_label") or "").strip() or not str(row.get("raw_text") or "").strip():
        return False
    try:
        return float(row.get("value")) == float(value)
    except (TypeError, ValueError):
        return False


def nutrition_complete(product: dict[str, Any]) -> bool:
    nutrition = product.get("nutrition")
    return bool(
        isinstance(nutrition, dict)
        and nutrition.get("basis_g") == 100
        and nutrition.get("confidence") == "confirmed"
        and all(nutrition_field_is_provenanced(nutrition, field) for field in NUTRITION_FIELDS)
    )


def product_identity_verified(product: dict[str, Any]) -> bool:
    expected = url_product_id(product.get("product_url"))
    observed = url_product_id(product.get("observed_page_url"))
    return bool(expected and expected == observed == external_id(product))


def catalog_issues(catalog_path: Path, out_root: Path, data_root: Path) -> list[dict[str, Any]]:
    if not catalog_path.is_file():
        return [{"file": str(catalog_path), "issue": "catalog_missing"}]
    try:
        catalog = read_json(catalog_path)
    except Exception as exc:
        return [{"file": str(catalog_path), "issue": "catalog_invalid_json", "detail": repr(exc)[:300]}]
    if not isinstance(catalog, dict):
        return [{"file": str(catalog_path), "issue": "catalog_invalid_root"}]
    source = catalog.get("source") if isinstance(catalog.get("source"), dict) else {}
    rows = catalog.get("categories") if isinstance(catalog.get("categories"), list) else []
    summary = catalog.get("summary") if isinstance(catalog.get("summary"), dict) else {}
    issues: list[dict[str, Any]] = []
    if source.get("schema_version") != 2 or not rows or summary.get("total") != len(rows):
        issues.append({"file": str(catalog_path), "issue": "catalog_unverified"})
    for row in rows:
        if not isinstance(row, dict):
            issues.append({"file": str(catalog_path), "issue": "catalog_invalid_row"})
            continue
        if row.get("status") != "done":
            issues.append(
                {
                    "file": str(row.get("output_file") or catalog_path),
                    "issue": "catalog_category_incomplete",
                    "status": row.get("status"),
                }
            )
            continue
        output_file = str(row.get("output_file") or "").strip()
        if not output_file:
            issues.append({"file": str(catalog_path), "issue": "catalog_output_missing_path"})
            continue
        try:
            output_path = resolve_data_path(output_file, data_root)
        except ValueError as exc:
            issues.append({"file": output_file, "issue": "catalog_output_invalid_path", "detail": str(exc)[:300]})
            continue
        if not output_path.is_file():
            issues.append({"file": output_file, "issue": "catalog_output_missing"})
            continue
        try:
            output_path.relative_to(out_root)
        except ValueError:
            issues.append({"file": str(output_path), "issue": "catalog_output_outside_out_dir"})
    return issues


def product_score(product: dict[str, Any]) -> int:
    score = 0
    score += 20 if product.get("composition") else 0
    score += 10 if nutrition_complete(product) else 0
    score += 2 if product.get("name") else 0
    score += 1 if product.get("images") else 0
    return score


def add_category_membership(product: dict[str, Any], payload: dict[str, Any]) -> None:
    memberships = product.setdefault("_memberships", set())
    section = payload.get("section") if isinstance(payload.get("section"), dict) else {}
    category = payload.get("category") if isinstance(payload.get("category"), dict) else {}
    memberships.add((str(section.get("slug") or ""), str(category.get("slug") or "")))


def serialise_product(product: dict[str, Any]) -> dict[str, Any]:
    result = {key: value for key, value in product.items() if key != "_memberships"}
    result["category_memberships"] = [
        {"section_slug": section_slug, "category_slug": category_slug}
        for section_slug, category_slug in sorted(product.get("_memberships", set()))
    ]
    return result


def main() -> None:
    args = parse_args()
    data_root = resolve_data_root(args.workspace)
    root = resolve_data_path(args.out_dir, data_root)
    output_path = resolve_data_path(args.output, data_root)
    files = sorted(root.rglob("*.json")) if root.is_dir() else []
    files_total = valid_files = 0
    observations = 0
    category_issues: list[dict[str, Any]] = []
    best_by_id: dict[str, dict[str, Any]] = {}
    duplicate_observations = 0
    no_identity = 0

    if not files:
        category_issues.append({"file": str(root), "issue": "no_export_files"})
    if args.catalog.strip():
        category_issues.extend(catalog_issues(resolve_data_path(args.catalog, data_root), root, data_root))

    for path in files:
        files_total += 1
        try:
            payload = read_json(path)
        except Exception as exc:
            category_issues.append({"file": str(path), "issue": "invalid_json", "detail": repr(exc)[:300]})
            continue
        if not isinstance(payload, dict):
            category_issues.append({"file": str(path), "issue": "invalid_root"})
            continue
        valid_files += 1
        items = payload.get("items") if isinstance(payload.get("items"), list) else []
        products = payload.get("products") if isinstance(payload.get("products"), list) else []
        errors = payload.get("errors") if isinstance(payload.get("errors"), list) else []
        relative = path.relative_to(root).as_posix()
        if not items:
            category_issues.append({"file": relative, "issue": "empty_listing"})
        if len(products) < len(items):
            category_issues.append({"file": relative, "issue": "details_missing", "items": len(items), "products": len(products)})
        if errors:
            category_issues.append({"file": relative, "issue": "product_errors", "count": len(errors)})
        listing = payload.get("listing") if isinstance(payload.get("listing"), dict) else None
        source = payload.get("source") if isinstance(payload.get("source"), dict) else {}
        if str(source.get("extractor_version") or "") != "2.1":
            category_issues.append({"file": relative, "issue": "legacy_or_unknown_extractor"})
        if not isinstance(listing, dict) or listing.get("complete") is not True:
            category_issues.append(
                {"file": relative, "issue": "listing_unverified", "reason": listing.get("stop_reason") if listing else None}
            )

        invalid_identity_count = sum(
            1 for product in products if isinstance(product, dict) and not product_identity_verified(product)
        )
        if invalid_identity_count:
            category_issues.append(
                {"file": relative, "issue": "product_identity_unverified", "count": invalid_identity_count}
            )

        # A v2 category can still carry legacy product records, e.g. when a
        # refresh failed and the previous row was kept. Check each record, not
        # just the category header, or the export looks health-ready.
        stale_records = [
            external_id(product)
            for product in products
            if isinstance(product, dict)
            and isinstance(product.get("source"), dict)
            and str(product["source"].get("mode") or "") not in PRODUCT_RECORD_MODES
        ]
        if stale_records:
            category_issues.append(
                {
                    "file": relative,
                    "issue": "product_record_not_current_version",
                    "count": len(stale_records),
                    "sample": [product_id for product_id in stale_records[:5] if product_id],
                }
            )
        for product in products:
            if not isinstance(product, dict):
                continue
            observations += 1
            product_id = external_id(product)
            if not product_id:
                no_identity += 1
                continue
            candidate = dict(product)
            add_category_membership(candidate, payload)
            old = best_by_id.get(product_id)
            if old:
                duplicate_observations += 1
                add_category_membership(old, payload)
                if product_score(candidate) > product_score(old):
                    candidate["_memberships"].update(old["_memberships"])
                    best_by_id[product_id] = candidate
            else:
                best_by_id[product_id] = candidate

    unique = list(best_by_id.values())
    if not unique:
        category_issues.append({"file": str(root), "issue": "no_products"})
    missing_composition = [product for product in unique if not str(product.get("composition") or "").strip()]
    missing_nutrition = [product for product in unique if not nutrition_complete(product)]
    placeholder_name = [
        product
        for product in unique
        if str(product.get("name") or "").strip().lower() in PLACEHOLDER_NAMES
    ]
    legacy_unsafe_nutrition = [
        product
        for product in unique
        if isinstance(product.get("nutrition"), dict)
        and any(product["nutrition"].get(field) is not None for field in NUTRITION_FIELDS)
        and not nutrition_complete(product)
    ]
    limit = max(0, args.max_queue)
    report = {
        "schema_version": 2,
        "source": {"out_dir": str(root)},
        "summary": {
            "files_total": files_total,
            "files_valid": valid_files,
            "product_observations": observations,
            "unique_products": len(unique),
            "duplicate_observations": duplicate_observations,
            "products_without_identity": no_identity,
            "composition_complete": len(unique) - len(missing_composition),
            "nutrition_complete": len(unique) - len(missing_nutrition),
            "health_ready_products": sum(
                bool(str(product.get("composition") or "").strip()) and nutrition_complete(product)
                for product in unique
            ),
            "legacy_or_partial_nutrition": len(legacy_unsafe_nutrition),
            "category_issues": len(category_issues),
            "ready_for_health_decisions": not (
                category_issues or no_identity or missing_composition or missing_nutrition or placeholder_name
            ),
        },
        "category_issues": category_issues,
        "queues": {
            "missing_composition": [serialise_product(product) for product in missing_composition[:limit]],
            "missing_complete_nutrition": [serialise_product(product) for product in missing_nutrition[:limit]],
            "placeholder_name": [serialise_product(product) for product in placeholder_name[:limit]],
        },
    }
    write_json_atomic(output_path, report)
    summary = report["summary"]
    print(f"Report: {output_path}")
    print(
        "Unique products={unique_products}; composition={composition_complete}; full nutrition={nutrition_complete}; issues={category_issues}".format(
            **summary
        )
    )
    if args.strict and not summary["ready_for_health_decisions"]:
        raise SystemExit(3)


if __name__ == "__main__":
    main()
