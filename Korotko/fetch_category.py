"""Выгрузка одной категории Kuper в устойчивый формат Korotko v2."""

from __future__ import annotations

import argparse
import asyncio
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from playwright.async_api import async_playwright

from smartfood_paths import default_browser_profile, resolve_data_path, resolve_data_root

from Korotko.browser import (
    ANTIBOT_EXIT_CODE,
    AntiBotDetectedError,
    ListingResult,
    collect_product_cards,
    ensure_page_ready,
    human_delay,
    open_browser_context,
    read_category_meta,
)
from Korotko.io_utils import read_json, write_json_atomic
from Korotko.nutrition import NUTRITION_FIELDS
from Korotko.page_extract import PRODUCT_RECORD_VERSION, extract_korotko_compact


EXTRACTOR_VERSION = PRODUCT_RECORD_VERSION


def repo_workspace(value: str) -> Path:
    """Compatibility wrapper for the historical ``--workspace`` option."""
    return resolve_data_root(value)


def iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def category_url(slug: str) -> str:
    """Category URL for either Kuper surface.

    `https://` slugs are used verbatim, which covers the redesigned storefront
    at web.kuper.ru where a category is a full path rather than a bare slug.
    """
    if slug.startswith("http://") or slug.startswith("https://"):
        return slug
    return f"https://kuper.ru/categories/{slug}"


def catalog_path_value(path: Path, workspace: Path) -> str:
    """Use a relative path when possible, otherwise preserve a valid absolute one."""
    try:
        return path.relative_to(workspace).as_posix()
    except ValueError:
        return str(path)


def default_profile_dir() -> str:
    return str(default_browser_profile("kuper"))


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Kuper: выгрузить одну категорию в Korotko/out.")
    parser.add_argument("--workspace", default="", help="Корень данных (совместимо с прежним workspace).")
    parser.add_argument("--section-slug", required=True)
    parser.add_argument("--section-name", default="")
    parser.add_argument("--category-slug", required=True)
    parser.add_argument("--category-name", default="")
    parser.add_argument("--catalog", default="Korotko/catalog.json", help="Каталог прогресса.")
    parser.add_argument("--output", required=True, help="Итоговый JSON относительно корня данных.")
    parser.add_argument(
        "--items-from",
        default="",
        help="Только аварийный URL-seed из старого JSON; не подтверждает полноту листинга.",
    )
    parser.add_argument("--cdp-url", default=None, help="URL уже открытого Edge/Chrome с CDP.")
    parser.add_argument("--profile-dir", default=default_profile_dir(), help="Профиль Playwright вне репозитория.")
    parser.add_argument("--browser-channel", default=None, help="Например msedge или chrome.")
    parser.add_argument("--headed", action="store_true", help="Открыть видимый браузер при запуске без CDP.")
    parser.add_argument("--max-products", type=int, default=0, help="0 = без потолка; лимит нужен только для dev-прогона.")
    parser.add_argument("--timeout-sec", type=int, default=180)
    parser.add_argument("--delay-sec", type=float, default=2.5)
    parser.add_argument("--jitter-sec", type=float, default=1.2)
    parser.add_argument("--max-scrolls", type=int, default=1_000)
    parser.add_argument("--allow-stalled-listing", action="store_true", help="Явно разрешить непроверенный конец листинга.")
    parser.add_argument("--allow-empty-category", action="store_true", help="Явно признать пустую категорию завершённой.")
    parser.add_argument("--refresh-all", action="store_true", help="Повторно открыть все уже сохранённые товары.")
    parser.add_argument(
        "--refresh-missing",
        action="store_true",
        help="Повторно открыть товары без состава или полного подтверждённого КБЖУ.",
    )
    parser.add_argument("--continue-on-product-error", action=argparse.BooleanOptionalAction, default=True)
    parser.add_argument("--antibot-mode", choices=["manual", "wait", "exit"], default="exit")
    parser.add_argument("--antibot-wait-sec", type=float, default=300.0)
    parser.add_argument("--antibot-checks", type=int, default=3)
    return parser.parse_args()


def extract_external_id(url: str) -> str | None:
    match = re.search(r"/products/(\d+)", url)
    return match.group(1) if match else None


def load_items_from_existing(path: Path, max_products: int) -> list[dict[str, Any]]:
    payload = read_json(path)
    rows = payload.get("items") if isinstance(payload, dict) else None
    result: list[dict[str, Any]] = []
    seen: set[str] = set()
    if not isinstance(rows, list):
        return result
    for row in rows:
        if not isinstance(row, dict) or not isinstance(row.get("product_url"), str):
            continue
        url = row["product_url"]
        if url in seen:
            continue
        seen.add(url)
        result.append(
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
        if max_products > 0 and len(result) >= max_products:
            break
    return result


def existing_products(path: Path, *, refresh_all: bool) -> tuple[dict[str, dict[str, Any]], list[dict[str, Any]]]:
    if refresh_all or not path.is_file():
        return {}, []
    try:
        payload = read_json(path)
    except Exception:
        return {}, []
    products = payload.get("products") if isinstance(payload, dict) else None
    errors = payload.get("errors") if isinstance(payload, dict) else None
    by_url = {
        str(product["product_url"]): product
        for product in products or []
        if isinstance(product, dict) and product.get("product_url")
    }
    return by_url, [error for error in errors or [] if isinstance(error, dict)]


def needs_refresh(product: dict[str, Any], *, refresh_missing: bool) -> bool:
    # v1 records do not have per-field provenance and must be upgraded the next
    # time their category is run; retaining them would make a v2 envelope look
    # more trustworthy than its contents.
    if not isinstance(product.get("quality"), dict):
        return True
    if product.get("extractor_version") != EXTRACTOR_VERSION:
        return True
    expected_id = extract_external_id(str(product.get("product_url") or ""))
    observed_id = extract_external_id(str(product.get("observed_page_url") or ""))
    if not expected_id or expected_id != observed_id or str(product.get("external_id") or "") != expected_id:
        return True
    if not refresh_missing:
        return False
    nutrition = product.get("nutrition") if isinstance(product.get("nutrition"), dict) else {}
    has_complete_nutrition = (
        nutrition.get("confidence") == "confirmed"
        and nutrition.get("basis_g") == 100
        and all(nutrition.get(field) is not None for field in NUTRITION_FIELDS)
    )
    return not bool(product.get("composition")) or not has_complete_nutrition


def make_quality(
    *,
    items: list[dict[str, Any]],
    products: list[dict[str, Any]],
    errors: list[dict[str, Any]],
    listing: ListingResult,
) -> dict[str, Any]:
    nutrition_states = [
        product.get("quality", {}).get("nutrition")
        for product in products
        if isinstance(product.get("quality"), dict)
    ]
    return {
        "listing_complete": listing.is_complete,
        "listing_stop_reason": listing.stop_reason,
        "listing_scrolls": listing.scrolls,
        "items_count": len(items),
        "products_count": len(products),
        "failed_products_count": len(errors),
        "missing_product_details_count": max(0, len(items) - len(products)),
        "composition_present_count": sum(bool(product.get("composition")) for product in products),
        "nutrition_complete_count": nutrition_states.count("complete"),
        "nutrition_partial_count": nutrition_states.count("partial"),
        "nutrition_missing_count": nutrition_states.count("missing"),
        "nutrition_conflict_count": nutrition_states.count("conflict"),
    }


async def select_category_page(context, cdp_url: str | None):
    """Picks the tab this run should drive.

    An external profile can hold several tabs; reusing whichever is first would
    navigate an unrelated page and leave the real one stale.
    """
    host = "kuper.ru" if not cdp_url else ""
    for existing in context.pages:
        if not host or host in (existing.url or ""):
            return existing
    return await context.new_page()


def build_payload(
    *,
    args: argparse.Namespace,
    items: list[dict[str, Any]],
    products_by_url: dict[str, dict[str, Any]],
    errors_by_url: dict[str, dict[str, Any]],
    listing: ListingResult,
    meta: dict[str, Any],
) -> dict[str, Any]:
    products = [products_by_url[row["product_url"]] for row in items if row.get("product_url") in products_by_url]
    item_urls = {str(row.get("product_url")) for row in items if row.get("product_url")}
    # A failed refresh of an already-known product must still surface its error,
    # otherwise the stale row is kept and the category resolves to `done`.
    errors = [errors_by_url[url] for url in sorted(errors_by_url) if url in item_urls]
    quality = make_quality(items=items, products=products, errors=errors, listing=listing)
    return {
        "source": {
            "retailer": "kuper",
            "mode": "korotko-v2",
            "extractor_version": EXTRACTOR_VERSION,
            "category_url": category_url(args.category_slug),
            "fetched_at": iso_now(),
        },
        "section": {"slug": args.section_slug, "name": args.section_name or None},
        "category": {
            "slug": args.category_slug,
            "name": args.category_name or meta.get("h1"),
            "breadcrumbs": meta.get("breadcrumbs", []),
        },
        "listing": {
            "source": "historical_seed" if args.items_from else "live",
            "stop_reason": listing.stop_reason,
            "complete": listing.is_complete,
            "scrolls": listing.scrolls,
        },
        "items": items,
        "products": products,
        "errors": errors,
        "quality": quality,
    }


def update_catalog_row(
    catalog_path: Path,
    args: argparse.Namespace,
    *,
    status: str,
    error: str | None,
    output_file: str | None,
    quality: dict[str, Any] | None,
) -> None:
    if not catalog_path.is_file():
        return
    data = read_json(catalog_path)
    rows = data.get("categories") if isinstance(data, dict) else None
    if not isinstance(rows, list):
        return
    now = iso_now()
    for row in rows:
        if not isinstance(row, dict):
            continue
        if row.get("section_slug") != args.section_slug or row.get("category_slug") != args.category_slug:
            continue
        row.update(
            {
                "status": status,
                "error": error,
                "updated_at": now,
                "output_file": output_file or row.get("output_file"),
                "products_count": (quality or {}).get("products_count", row.get("products_count", 0)),
                "quality": quality,
            }
        )
        if status == "done":
            row["fetched_at"] = now
        break
    counts = {name: sum(row.get("status") == name for row in rows if isinstance(row, dict)) for name in ("done", "pending", "partial", "error")}
    data["summary"] = {"total": len(rows), **counts, "incomplete": counts["pending"] + counts["partial"] + counts["error"], "updated_at": now}
    write_json_atomic(catalog_path, data)


def resolve_status(payload: dict[str, Any], args: argparse.Namespace) -> tuple[str, str | None]:
    quality = payload["quality"]
    if quality["failed_products_count"] or quality["missing_product_details_count"]:
        return "partial", "Some product detail pages were not exported"
    allowed_stall = args.allow_stalled_listing and quality["listing_stop_reason"] == "stalled"
    if not quality["listing_complete"]:
        if allowed_stall:
            return "partial", "Listing stalled and was explicitly allowed, but completeness remains unverified"
        return "partial", f"Listing ended with {quality['listing_stop_reason']}; completeness is unverified"
    if quality["items_count"] == 0 and not args.allow_empty_category:
        return "partial", "Listing has no products; needs manual verification"
    return "done", None


async def run_category(args: argparse.Namespace) -> tuple[str, dict[str, Any]]:
    data_root = repo_workspace(args.workspace)
    output_path = resolve_data_path(args.output, data_root)
    catalog_path = resolve_data_path(args.catalog, data_root)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    existing_by_url, previous_errors = existing_products(output_path, refresh_all=args.refresh_all)
    errors_by_url = {str(error.get("product_url")): error for error in previous_errors if error.get("product_url")}
    meta: dict[str, Any] = {}

    async with async_playwright() as playwright:
        context, _browser, owns_context = await open_browser_context(
            playwright,
            cdp_url=args.cdp_url,
            profile_dir=resolve_data_path(args.profile_dir, data_root),
            headed=args.headed,
            browser_channel=args.browser_channel,
        )
        page = await select_category_page(context, args.cdp_url)
        try:
            start_url = category_url(args.category_slug)
            await ensure_page_ready(
                page,
                start_url,
                timeout_sec=args.timeout_sec,
                interactive_browser=bool(args.cdp_url or args.headed),
                antibot_mode=args.antibot_mode,
                antibot_wait_sec=args.antibot_wait_sec,
                antibot_checks=args.antibot_checks,
            )
            meta = await read_category_meta(page)
            if args.items_from:
                seed_path = resolve_data_path(args.items_from, data_root)
                items = load_items_from_existing(seed_path, args.max_products)
                listing = ListingResult(items, "historical_seed", 0)
                print(f"Loaded {len(items)} URL seeds from {seed_path}", flush=True)
            else:
                listing = await collect_product_cards(
                    page,
                    base_url=start_url,
                    max_products=args.max_products,
                    max_scrolls=args.max_scrolls,
                    delay_sec=args.delay_sec,
                    jitter_sec=args.jitter_sec,
                )
                items = listing.items

            for index, item in enumerate(items, start=1):
                product_url = item.get("product_url")
                if not product_url:
                    continue
                current = existing_by_url.get(product_url)
                if current and not needs_refresh(current, refresh_missing=args.refresh_missing):
                    continue
                print(f"[{index}/{len(items)}] {product_url}", flush=True)
                try:
                    await ensure_page_ready(
                        page,
                        product_url,
                        timeout_sec=args.timeout_sec,
                        interactive_browser=bool(args.cdp_url or args.headed),
                        antibot_mode=args.antibot_mode,
                        antibot_wait_sec=args.antibot_wait_sec,
                        antibot_checks=args.antibot_checks,
                    )
                    existing_by_url[product_url] = await extract_korotko_compact(page, product_url)
                    errors_by_url.pop(product_url, None)
                except AntiBotDetectedError:
                    raise
                except Exception as exc:
                    if not args.continue_on_product_error:
                        raise
                    errors_by_url[product_url] = {
                        "product_url": product_url,
                        "external_id": extract_external_id(product_url),
                        "error": repr(exc)[:500],
                        "attempted_at": iso_now(),
                    }
                    print(f"Product failed: {exc!r}", flush=True)

                checkpoint = build_payload(
                    args=args,
                    items=items,
                    products_by_url=existing_by_url,
                    errors_by_url=errors_by_url,
                    listing=listing,
                    meta=meta,
                )
                write_json_atomic(output_path, checkpoint)
                await human_delay(args.delay_sec, args.jitter_sec)
        finally:
            if owns_context:
                await context.close()

    payload = build_payload(
        args=args,
        items=items,
        products_by_url=existing_by_url,
        errors_by_url=errors_by_url,
        listing=listing,
        meta=meta,
    )
    write_json_atomic(output_path, payload)
    status, error = resolve_status(payload, args)
    output_rel = catalog_path_value(output_path, data_root)
    update_catalog_row(catalog_path, args, status=status, error=error, output_file=output_rel, quality=payload["quality"])
    print(f"{status.upper()}. {output_rel} products={payload['quality']['products_count']}", flush=True)
    return status, payload


async def main_async() -> None:
    args = parse_args()
    data_root = repo_workspace(args.workspace)
    catalog_path = resolve_data_path(args.catalog, data_root)
    output_path = resolve_data_path(args.output, data_root)
    output_rel = catalog_path_value(output_path, data_root)
    try:
        status, _payload = await run_category(args)
    except AntiBotDetectedError as exc:
        update_catalog_row(catalog_path, args, status="error", error=str(exc), output_file=output_rel, quality=None)
        print(str(exc), flush=True)
        raise SystemExit(ANTIBOT_EXIT_CODE)
    except Exception as exc:
        update_catalog_row(catalog_path, args, status="error", error=repr(exc)[:500], output_file=output_rel, quality=None)
        raise
    if status != "done":
        raise SystemExit(3)


def main() -> None:
    asyncio.run(main_async())


if __name__ == "__main__":
    main()
