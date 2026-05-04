"""Выгрузка одной категории Kuper в компактном формате (папка Korotko)."""

from __future__ import annotations

import argparse
import asyncio
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

_REPO_ROOT = Path(__file__).resolve().parent.parent
_KOROTKO_DIR = Path(__file__).resolve().parent
for _d in (_REPO_ROOT, _KOROTKO_DIR):
    if str(_d) not in sys.path:
        sys.path.insert(0, str(_d))

from playwright.async_api import Page, async_playwright

from kuper_fetch_category import (
    collect_product_cards,
    ensure_category_ready,
    human_delay,
    read_category_meta,
)
from kuper_fetch_product import detect_antibot
from page_extract import extract_korotko_compact

ANTIBOT_EXIT_CODE = 75


class AntiBotDetectedError(RuntimeError):
    pass


def repo_workspace(arg: str) -> Path:
    if arg.strip():
        return Path(arg).resolve()
    return _REPO_ROOT


def iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def category_url(slug: str) -> str:
    return f"https://kuper.ru/categories/{slug}"


def extract_external_id(url: str) -> str | None:
    m = re.search(r"/products/(\d+)", url)
    return m.group(1) if m else None


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Kuper: компактная выгрузка одной категории в Korotko.")
    p.add_argument(
        "--workspace",
        default="",
        help="Корень репозитория (по умолчанию родитель папки Korotko).",
    )
    p.add_argument("--section-slug", required=True)
    p.add_argument("--section-name", default="")
    p.add_argument("--category-slug", required=True)
    p.add_argument("--category-name", default="")
    p.add_argument("--catalog", default="Korotko/catalog.json", help="Каталог прогресса (обновляется).")
    p.add_argument("--output", required=True, help="Путь JSON результата.")
    p.add_argument("--resume-file", default="", help="По умолчанию Korotko/resume/<section>__<slug>.json.")
    p.add_argument(
        "--items-from",
        default="",
        help="JSON старой выгрузки (items) — взять product_url без скролла листинга.",
    )
    p.add_argument("--cdp-url", default="http://127.0.0.1:9222")
    p.add_argument("--max-products", type=int, default=500)
    p.add_argument("--timeout-sec", type=int, default=180)
    p.add_argument("--delay-sec", type=float, default=3.0)
    p.add_argument("--jitter-sec", type=float, default=1.2)
    p.add_argument("--max-scrolls", type=int, default=120)
    p.add_argument(
        "--antibot-mode",
        choices=["manual", "wait", "exit"],
        default="exit",
    )
    p.add_argument("--antibot-wait-sec", type=float, default=300.0)
    p.add_argument("--antibot-checks", type=int, default=3)
    return p.parse_args()


async def resolve_antibot(
    page: Page,
    interactive_browser: bool,
    mode: str,
    wait_sec: float,
    max_checks: int,
) -> None:
    if not await detect_antibot(page):
        return
    if mode == "exit":
        raise AntiBotDetectedError("anti-bot")
    max_checks = max(1, max_checks)
    for attempt in range(1, max_checks + 1):
        sleep_ms = int(max(1.0, wait_sec) * 1000)
        print(f"Anti-bot wait {attempt}/{max_checks} ({wait_sec:.0f}s)...", flush=True)
        await page.wait_for_timeout(sleep_ms)
        try:
            await page.reload(wait_until="domcontentloaded", timeout=120000)
        except Exception:
            pass
        await page.wait_for_timeout(2500)
        if not await detect_antibot(page):
            return
    raise RuntimeError("Anti-bot still active")


def load_items_from_existing(path: Path, max_n: int) -> list[dict[str, Any]]:
    data = json.loads(path.read_text(encoding="utf-8"))
    items = data.get("items") or []
    out: list[dict[str, Any]] = []
    if not isinstance(items, list):
        return out
    for row in items:
        if not isinstance(row, dict):
            continue
        url = row.get("product_url")
        if not url:
            continue
        out.append(
            {
                "product_url": url,
                "external_id": row.get("external_id") or extract_external_id(url),
                "name": row.get("name"),
                "price_text": row.get("price_text"),
                "old_price_text": row.get("old_price_text"),
                "image": row.get("image"),
                "card_text": row.get("card_text"),
            }
        )
        if len(out) >= max_n:
            break
    return out


def load_resume(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {"products_done": []}
    try:
        d = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(d, dict) and isinstance(d.get("products_done"), list):
            return d
    except Exception:
        pass
    return {"products_done": []}


def save_resume(path: Path, done: list[str]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps({"products_done": sorted(set(done))}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


def append_progress_md(workspace: Path, line: str) -> None:
    md_path = workspace / "Korotko" / "progress.md"
    md_path.parent.mkdir(parents=True, exist_ok=True)
    if not md_path.exists():
        md_path.write_text(
            "# Kuper Korotko — прогресс по категориям\n\n",
            encoding="utf-8",
        )
    with md_path.open("a", encoding="utf-8") as f:
        f.write(line.rstrip() + "\n")


def update_catalog_row(
    catalog_path: Path,
    section_slug: str,
    category_slug: str,
    *,
    status: str,
    error: str | None = None,
    products_count: int | None = None,
    output_file: str | None = None,
) -> None:
    if not catalog_path.exists():
        return
    data = json.loads(catalog_path.read_text(encoding="utf-8"))
    rows = data.get("categories")
    if not isinstance(rows, list):
        return
    now = iso_now()
    for row in rows:
        if not isinstance(row, dict):
            continue
        if row.get("section_slug") == section_slug and row.get("category_slug") == category_slug:
            row["status"] = status
            row["updated_at"] = now
            if error is not None:
                row["error"] = error
            if products_count is not None:
                row["products_count"] = products_count
            if output_file is not None:
                row["output_file"] = output_file
            if status == "done":
                row["fetched_at"] = now
            break
    done = sum(1 for r in rows if isinstance(r, dict) and r.get("status") == "done")
    pending = sum(1 for r in rows if isinstance(r, dict) and r.get("status") == "pending")
    err = sum(1 for r in rows if isinstance(r, dict) and r.get("status") == "error")
    data["summary"] = {
        "total": len(rows),
        "done": done,
        "pending": pending,
        "error": err,
        "updated_at": now,
    }
    catalog_path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


async def main_async() -> None:
    args = parse_args()
    workspace = repo_workspace(args.workspace)
    output_path = (workspace / args.output).resolve() if not Path(args.output).is_absolute() else Path(args.output).resolve()
    output_path.parent.mkdir(parents=True, exist_ok=True)
    catalog_path = (workspace / args.catalog).resolve()

    resume_path = (
        Path(args.resume_file).resolve()
        if args.resume_file
        else (workspace / "Korotko" / "resume" / f"{args.section_slug}__{args.category_slug}.json")
    )
    resume_path.parent.mkdir(parents=True, exist_ok=True)

    load_resume(resume_path)

    interactive_browser = bool(args.cdp_url)

    try:
        await _run_category_body(
            args,
            workspace,
            output_path,
            catalog_path,
            resume_path,
            interactive_browser,
        )
    except AntiBotDetectedError:
        raise
    except Exception as exc:
        update_catalog_row(
            catalog_path,
            args.section_slug,
            args.category_slug,
            status="error",
            error=repr(exc)[:500],
        )
        append_progress_md(
            workspace,
            f"\n## {iso_now()} — **{args.category_name or args.category_slug}** (`{args.category_slug}`) / {args.section_slug}\n"
            f"- Статус: **error** — `{repr(exc)[:200]}`\n",
        )
        raise


async def _run_category_body(
    args: argparse.Namespace,
    workspace: Path,
    output_path: Path,
    catalog_path: Path,
    resume_path: Path,
    interactive_browser: bool,
) -> None:
    start_url = category_url(args.category_slug)

    async with async_playwright() as p:
        browser = await p.chromium.connect_over_cdp(args.cdp_url)
        context = browser.contexts[0] if browser.contexts else await browser.new_context()
        page = context.pages[0] if context.pages else await context.new_page()

        items_out: list[dict[str, Any]] = []
        if args.items_from:
            ip = (workspace / args.items_from).resolve() if not Path(args.items_from).is_absolute() else Path(args.items_from).resolve()
            if ip.exists():
                items_out = load_items_from_existing(ip, args.max_products)
                print(f"Loaded {len(items_out)} URLs from {ip}", flush=True)
        if not items_out:
            await ensure_category_ready(
                page,
                start_url,
                timeout_sec=args.timeout_sec,
                interactive_browser=interactive_browser,
                antibot_mode=args.antibot_mode,
                antibot_wait_sec=args.antibot_wait_sec,
                antibot_checks=args.antibot_checks,
            )
            await resolve_antibot(
                page,
                interactive_browser,
                args.antibot_mode,
                args.antibot_wait_sec,
                args.antibot_checks,
            )
            meta = await read_category_meta(page)
            await human_delay(args.delay_sec, args.jitter_sec)
            cards = await collect_product_cards(
                page,
                start_url,
                args.max_products,
                args.max_scrolls,
                args.delay_sec,
                args.jitter_sec,
            )
            items_out = cards
            global_meta = meta
        else:
            await ensure_category_ready(
                page,
                start_url,
                timeout_sec=args.timeout_sec,
                interactive_browser=interactive_browser,
                antibot_mode=args.antibot_mode,
                antibot_wait_sec=args.antibot_wait_sec,
                antibot_checks=args.antibot_checks,
            )
            meta = await read_category_meta(page)
            global_meta = meta

        products_by_url: dict[str, dict[str, Any]] = {}
        if output_path.exists():
            try:
                prev = json.loads(output_path.read_text(encoding="utf-8"))
                for x in prev.get("products") or []:
                    if isinstance(x, dict) and x.get("product_url"):
                        products_by_url[str(x["product_url"])] = x
            except Exception:
                pass
        for idx, it in enumerate(items_out, start=1):
            url = it.get("product_url")
            if not url:
                continue
            if url in products_by_url:
                continue
            print(f"[{idx}/{len(items_out)}] {url}", flush=True)
            await ensure_category_ready(
                page,
                url,
                timeout_sec=args.timeout_sec,
                interactive_browser=interactive_browser,
                antibot_mode=args.antibot_mode,
                antibot_wait_sec=args.antibot_wait_sec,
                antibot_checks=args.antibot_checks,
            )
            await resolve_antibot(
                page,
                interactive_browser,
                args.antibot_mode,
                args.antibot_wait_sec,
                args.antibot_checks,
            )
            compact = await extract_korotko_compact(page, url)
            products_by_url[url] = compact
            save_resume(resume_path, list(products_by_url.keys()))

            products_ordered = [
                products_by_url[u]
                for row in items_out
                if (u := row.get("product_url")) and u in products_by_url
            ]
            payload = {
                "source": {
                    "retailer": "kuper",
                    "mode": "korotko",
                    "category_url": start_url,
                    "fetched_at": iso_now(),
                },
                "section": {
                    "slug": args.section_slug,
                    "name": args.section_name or None,
                },
                "category": {
                    "slug": args.category_slug,
                    "name": args.category_name or (global_meta or {}).get("h1"),
                    "breadcrumbs": (global_meta or {}).get("breadcrumbs", []),
                },
                "items": items_out,
                "products": products_ordered,
            }
            output_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
            await human_delay(args.delay_sec, args.jitter_sec)

        products_ordered = [
            products_by_url[u]
            for row in items_out
            if (u := row.get("product_url")) and u in products_by_url
        ]
        payload = {
            "source": {
                "retailer": "kuper",
                "mode": "korotko",
                "category_url": start_url,
                "fetched_at": iso_now(),
            },
            "section": {
                "slug": args.section_slug,
                "name": args.section_name or None,
            },
            "category": {
                "slug": args.category_slug,
                "name": args.category_name or (global_meta or {}).get("h1"),
                "breadcrumbs": (global_meta or {}).get("breadcrumbs", []),
            },
            "items": items_out,
            "products": products_ordered,
        }
        output_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    rel_out = output_path.relative_to(workspace).as_posix()
    update_catalog_row(
        catalog_path,
        args.section_slug,
        args.category_slug,
        status="done",
        error=None,
        products_count=len(products_ordered),
        output_file=rel_out,
    )
    append_progress_md(
        workspace,
        f"\n## {iso_now()} — **{args.category_name or args.category_slug}** (`{args.category_slug}`) / {args.section_slug}\n"
        f"- Статус: **done**\n"
        f"- Файл: `{rel_out}`\n"
        f"- Карточек (products): {len(products_ordered)}\n",
    )
    print(f"Done. {rel_out} products={len(products_ordered)}", flush=True)


def main() -> None:
    try:
        asyncio.run(main_async())
    except AntiBotDetectedError:
        print("Anti-bot detected (exit mode).", flush=True)
        sys.exit(ANTIBOT_EXIT_CODE)


if __name__ == "__main__":
    main()
