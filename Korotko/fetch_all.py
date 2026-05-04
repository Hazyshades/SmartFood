"""Обойти все pending-категории из Korotko/catalog.json (по одной subprocess)."""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path
from typing import Any


def repo_root(arg: str) -> Path:
    if arg.strip():
        return Path(arg).resolve()
    return Path(__file__).resolve().parent.parent


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Kuper Korotko: выгрузить все pending категории из catalog.json")
    p.add_argument("--workspace", default="", help="Корень репо (по умолчанию родитель папки Korotko).")
    p.add_argument("--catalog", default="Korotko/catalog.json")
    p.add_argument("--cdp-url", default="http://127.0.0.1:9222")
    p.add_argument("--max-products", type=int, default=500)
    p.add_argument("--timeout-sec", type=int, default=180)
    p.add_argument("--delay-sec", type=float, default=20.0)
    p.add_argument("--jitter-sec", type=float, default=1.2)
    p.add_argument("--max-scrolls", type=int, default=120)
    p.add_argument(
        "--only-section",
        default=None,
        help="Ограничить section_slug (как в manifest).",
    )
    p.add_argument(
        "--antibot-mode",
        choices=["manual", "wait", "exit"],
        default="exit",
    )
    p.add_argument("--antibot-wait-sec", type=float, default=300.0)
    p.add_argument("--antibot-checks", type=int, default=3)
    return p.parse_args()


ANTIBOT_EXIT = 75


def main() -> None:
    args = parse_args()
    workspace = repo_root(args.workspace)
    catalog_path = (workspace / args.catalog).resolve()
    if not catalog_path.is_file():
        print(f"Catalog not found: {catalog_path}", flush=True)
        print("Run: python Korotko/build_catalog.py", flush=True)
        raise SystemExit(2)

    data = json.loads(catalog_path.read_text(encoding="utf-8"))
    rows: list[dict[str, Any]] = [r for r in (data.get("categories") or []) if isinstance(r, dict)]
    pending_rows = [
        r
        for r in rows
        if r.get("status") == "pending"
        and (not args.only_section or r.get("section_slug") == args.only_section)
    ]

    if not pending_rows:
        print("No pending categories.", flush=True)
        return

    script = (workspace / "Korotko" / "fetch_category.py").resolve()
    if not script.is_file():
        raise FileNotFoundError(script)

    for row in pending_rows:
        out_rel = str(row.get("output_file") or "")
        if not out_rel:
            continue
        out_path = (workspace / out_rel).resolve()
        out_path.parent.mkdir(parents=True, exist_ok=True)
        cmd = [
            sys.executable,
            "-u",
            str(script),
            "--workspace",
            str(workspace),
            "--section-slug",
            str(row["section_slug"]),
            "--section-name",
            str(row.get("section_name") or ""),
            "--category-slug",
            str(row["category_slug"]),
            "--category-name",
            str(row.get("category_name") or ""),
            "--catalog",
            str(catalog_path.relative_to(workspace)),
            "--output",
            str(out_path.relative_to(workspace)),
            "--cdp-url",
            args.cdp_url,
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
        ex = row.get("existing_items_file")
        if ex:
            cmd.extend(["--items-from", str(ex)])

        print("\n===", row.get("section_slug"), row.get("category_slug"), "===", flush=True)
        print(" ".join(cmd), flush=True)
        code = subprocess.run(cmd, cwd=str(workspace), check=False).returncode
        if code == ANTIBOT_EXIT:
            raise SystemExit(ANTIBOT_EXIT)
        if code != 0:
            print(f"Category failed exit={code}, stopping.", flush=True)
            raise SystemExit(code)

    print("\nAll pending in this pass finished.", flush=True)


if __name__ == "__main__":
    main()
