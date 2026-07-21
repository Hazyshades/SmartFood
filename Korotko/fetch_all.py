"""Оркестратор единого Korotko-контура без старых kuper subprocess-путей."""

from __future__ import annotations

import argparse
import subprocess
import sys
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from smartfood_paths import resolve_data_path, resolve_data_root


ANTIBOT_EXIT = 75
PARTIAL_EXIT = 3


def repo_root(value: str) -> Path:
    """Compatibility wrapper for the historical ``--workspace`` option."""
    return resolve_data_root(value)


def source_root() -> Path:
    """Return the source checkout used to import Korotko child modules."""
    return Path(__file__).resolve().parent.parent


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Kuper Korotko: выгрузить категории через один поддерживаемый контур.")
    parser.add_argument("--workspace", default="", help="Корень данных (совместимо с прежним workspace).")
    parser.add_argument("--catalog", default="Korotko/catalog.json")
    parser.add_argument("--cdp-url", default=None, help="CDP URL уже открытого браузера.")
    parser.add_argument("--profile-dir", default=None, help="Профиль для запуска без CDP (вне репо).")
    parser.add_argument("--browser-channel", default=None)
    parser.add_argument("--headed", action="store_true")
    parser.add_argument("--max-products", type=int, default=0, help="0 = без потолка.")
    parser.add_argument("--timeout-sec", type=int, default=180)
    parser.add_argument("--delay-sec", type=float, default=2.5)
    parser.add_argument("--jitter-sec", type=float, default=1.2)
    parser.add_argument("--max-scrolls", type=int, default=1_000)
    parser.add_argument("--scope", choices=["incomplete", "errors", "all"], default="incomplete")
    parser.add_argument("--only-section", default=None)
    parser.add_argument("--only-category", default=None)
    parser.add_argument("--use-legacy-url-seed", action="store_true", help="Только аварийно использовать kuper/data для URL.")
    parser.add_argument("--refresh-all", action="store_true", help="Повторно извлечь детали каждого товара выбранных категорий.")
    parser.add_argument("--refresh-missing", action="store_true", help="Повторно извлечь карточки без состава/полного КБЖУ.")
    parser.add_argument("--allow-stalled-listing", action="store_true")
    parser.add_argument("--allow-empty-category", action="store_true")
    parser.add_argument("--antibot-mode", choices=["manual", "wait", "exit"], default="exit")
    parser.add_argument("--antibot-wait-sec", type=float, default=300.0)
    parser.add_argument("--antibot-checks", type=int, default=3)
    return parser.parse_args()


def selected_rows(rows: list[dict[str, Any]], args: argparse.Namespace) -> list[dict[str, Any]]:
    statuses = {"pending", "partial", "error"} if args.scope == "incomplete" else ({"error"} if args.scope == "errors" else None)
    return [
        row
        for row in rows
        if (statuses is None or row.get("status") in statuses)
        and (not args.only_section or row.get("section_slug") == args.only_section)
        and (not args.only_category or row.get("category_slug") == args.only_category)
    ]


def category_command(data_root: Path, catalog_path: Path, row: dict[str, Any], args: argparse.Namespace) -> list[str]:
    output = str(row["output_file"])
    command = [
        sys.executable,
        "-u",
        "-m",
        "Korotko.fetch_category",
        "--workspace",
        str(data_root),
        "--section-slug",
        str(row["section_slug"]),
        "--section-name",
        str(row.get("section_name") or ""),
        "--category-slug",
        str(row["category_slug"]),
        "--category-name",
        str(row.get("category_name") or ""),
        "--catalog",
        str(catalog_path),
        "--output",
        output,
        "--max-products",
        str(args.max_products),
        "--timeout-sec",
        str(args.timeout_sec),
        "--delay-sec",
        str(args.delay_sec),
        "--jitter-sec",
        str(args.jitter_sec),
        "--max-scrolls",
        str(args.max_scrolls),
        "--antibot-mode",
        args.antibot_mode,
        "--antibot-wait-sec",
        str(args.antibot_wait_sec),
        "--antibot-checks",
        str(args.antibot_checks),
    ]
    if args.cdp_url:
        command.extend(["--cdp-url", args.cdp_url])
    if args.profile_dir:
        command.extend(["--profile-dir", args.profile_dir])
    if args.browser_channel:
        command.extend(["--browser-channel", args.browser_channel])
    if args.headed:
        command.append("--headed")
    if args.use_legacy_url_seed and row.get("legacy_items_file"):
        command.extend(["--items-from", str(row["legacy_items_file"])])
    if args.refresh_all:
        command.append("--refresh-all")
    if args.refresh_missing:
        command.append("--refresh-missing")
    if args.allow_stalled_listing:
        command.append("--allow-stalled-listing")
    if args.allow_empty_category:
        command.append("--allow-empty-category")
    return command


def main() -> None:
    args = parse_args()
    data_root = repo_root(args.workspace)
    catalog_path = resolve_data_path(args.catalog, data_root)
    if not catalog_path.is_file():
        raise SystemExit(f"Catalog not found: {catalog_path}. Run: python -m Korotko.build_catalog")
    import json

    payload = json.loads(catalog_path.read_text(encoding="utf-8"))
    rows = [row for row in payload.get("categories", []) if isinstance(row, dict)]
    queue = selected_rows(rows, args)
    if not queue:
        print("No selected categories.", flush=True)
        return

    partial_count = 0
    for index, row in enumerate(queue, start=1):
        command = category_command(data_root, catalog_path, row, args)
        print(f"\n=== [{index}/{len(queue)}] {row.get('section_slug')}/{row.get('category_slug')} ===", flush=True)
        code = subprocess.run(command, cwd=str(source_root()), check=False).returncode
        if code == ANTIBOT_EXIT:
            print("Stopped on anti-bot so a later run can resume safely.", flush=True)
            raise SystemExit(ANTIBOT_EXIT)
        if code == PARTIAL_EXIT:
            partial_count += 1
            continue
        if code != 0:
            print(f"Category failed with exit code {code}; stopping to preserve diagnostics.", flush=True)
            raise SystemExit(code)

    refreshed = json.loads(catalog_path.read_text(encoding="utf-8"))
    summary = refreshed.get("summary", {})
    print(f"Finished selected categories. Catalog incomplete={summary.get('incomplete', 'unknown')}", flush=True)
    if partial_count or int(summary.get("incomplete") or 0) > 0:
        raise SystemExit(PARTIAL_EXIT)


if __name__ == "__main__":
    main()
