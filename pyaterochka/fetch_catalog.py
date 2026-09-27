import argparse
import asyncio
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Sequence


if __package__ in (None, ""):
    repository_path = str(Path(__file__).resolve().parent.parent)
    if repository_path not in sys.path:
        sys.path.insert(0, repository_path)

from smartfood_paths import default_browser_profile, resolve_data_path, resolve_data_root, user_runtime_dir

from playwright.async_api import Error as PlaywrightError
from playwright.async_api import async_playwright


STOREFRONT_URL = "https://5ka.ru/"
CATEGORIES_API_TEMPLATE = "https://5d.5ka.ru/api/catalog/v2/stores/{sap}/categories"
PRODUCTS_LIST_API_TEMPLATE = (
    "https://5d.5ka.ru/api/catalog/v2/stores/{sap}/categories/{category_id}/products"
    "?mode=store&include_restrict=true&page={page}&limit={limit}"
)
PRODUCT_DETAIL_API_TEMPLATE = (
    "https://5d.5ka.ru/api/catalog/v2/stores/{sap}/products/{plu}"
    "?mode=store&include_restrict=true"
)
DEFAULT_OUTPUT_DIR = Path("pyaterochka") / "out"
CHECKPOINT_FILE_NAME = "catalog-export-checkpoint.json"


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def slugify(value: str) -> str:
    text = value.strip().lower()
    text = re.sub(r"[^a-z0-9а-яё]+", "-", text, flags=re.IGNORECASE)
    text = re.sub(r"-+", "-", text).strip("-")
    return text or "category"


async def wait_until_page_usable(page, timeout_sec: int) -> bool:
    total_ms = timeout_sec * 1000
    step_ms = 2000
    waited = 0
    while waited <= total_ms:
        url = page.url
        if "xpvnsulc" not in url:
            title = await page.title()
            if "доступ" not in title.lower():
                return True
        await page.wait_for_timeout(step_ms)
        waited += step_ms
    return False


async def get_delivery_panel_store(page) -> dict[str, Any] | None:
    try:
        raw = await page.evaluate("() => localStorage.getItem('DeliveryPanelStore')")
    except PlaywrightError:
        return None
    if not raw:
        return None
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        return None


BROWSER_FETCH_TIMEOUT_MS = 20_000
FETCH_MAX_ATTEMPTS = 3
FETCH_RETRY_BASE_DELAY_S = 1.5


async def browser_fetch_json(page, url: str) -> dict[str, Any]:
    """Fetches JSON through the page, with a timeout and bounded retries.

    A transient 429, reset connection or HTML error page must not be recorded
    as a finished category, so failures are retried before being reported.
    """
    last: dict[str, Any] | None = None
    for attempt in range(1, FETCH_MAX_ATTEMPTS + 1):
        try:
            result = await asyncio.wait_for(
                page.evaluate(
                    """async ({ url, timeoutMs }) => {
                        const controller = new AbortController();
                        const timer = setTimeout(() => controller.abort(), timeoutMs);
                        try {
                            const response = await fetch(url, {
                                method: 'GET',
                                credentials: 'include',
                                headers: { 'accept': 'application/json, text/plain, */*' },
                                signal: controller.signal,
                            });
                            const text = await response.text();
                            return { status: response.status, ok: response.ok, text };
                        } finally {
                            clearTimeout(timer);
                        }
                    }""",
                    {"url": url, "timeoutMs": BROWSER_FETCH_TIMEOUT_MS},
                ),
                timeout=BROWSER_FETCH_TIMEOUT_MS / 1000 + 5,
            )
        except (asyncio.TimeoutError, PlaywrightError) as error:
            last = {"status": 0, "ok": False, "url": url, "payload": {"error": str(error)}}
        else:
            try:
                payload = json.loads(result["text"])
            except json.JSONDecodeError:
                # An HTML error page lands here; it is a failure, not a payload.
                payload = None
            succeeded = bool(result["ok"]) and isinstance(payload, (dict, list))
            last = {
                "status": result["status"],
                "ok": succeeded,
                "url": url,
                "payload": payload if payload is not None else {"raw": result["text"]},
            }
            if succeeded:
                return last

        if attempt < FETCH_MAX_ATTEMPTS:
            await asyncio.sleep(FETCH_RETRY_BASE_DELAY_S * attempt)

    assert last is not None
    return last


def flatten_categories(nodes: Any, acc: list[dict[str, Any]] | None = None) -> list[dict[str, Any]]:
    acc = acc if acc is not None else []
    if isinstance(nodes, dict):
        maybe_list = nodes.get("categories") or nodes.get("children") or nodes.get("results") or nodes.get("items")
        if maybe_list is not None:
            return flatten_categories(maybe_list, acc)
        category_id = nodes.get("id") or nodes.get("category_id")
        name = nodes.get("name") or nodes.get("title")
        if category_id is not None and name:
            acc.append(
                {
                    "id": str(category_id),
                    "name": str(name),
                    "slug": str(nodes.get("slug") or slugify(str(name))),
                }
            )
        nested = nodes.get("categories") or nodes.get("children") or []
        if nested:
            flatten_categories(nested, acc)
        return acc
    if isinstance(nodes, list):
        for node in nodes:
            flatten_categories(node, acc)
        return acc
    return acc


def extract_product_plus(payload: Any) -> list[str]:
    products: list[Any]
    if isinstance(payload, dict):
        products = (
            payload.get("products")
            or payload.get("items")
            or payload.get("results")
            or payload.get("payload")
            or []
        )
        if isinstance(products, dict):
            products = products.get("products") or products.get("items") or []
    elif isinstance(payload, list):
        products = payload
    else:
        products = []

    plus: list[str] = []
    for item in products:
        if not isinstance(item, dict):
            continue
        plu = item.get("plu") or item.get("id") or item.get("product_plu")
        if plu is not None:
            plus.append(str(plu))
    return plus


def parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Export a multi-product Пятёрочка catalog into pyaterochka/out "
            "(canonical ingest input). Single-PLU debugging remains in fetch_product.py."
        )
    )
    parser.add_argument(
        "--sap-code",
        required=True,
        help="Store SAP code used for catalog API requests (e.g. 35XY).",
    )
    parser.add_argument(
        "--data-root",
        default=None,
        help="Logical data root. Defaults to SMARTFOOD_DATA_ROOT or the repository root.",
    )
    parser.add_argument(
        "--output-dir",
        default=str(DEFAULT_OUTPUT_DIR),
        help="Catalog export directory relative to --data-root when not absolute.",
    )
    parser.add_argument(
        "--city-id",
        default="moscow",
        help="City id recorded in the export manifest.",
    )
    parser.add_argument(
        "--max-categories",
        type=int,
        default=0,
        help="Optional limit on categories (0 = all).",
    )
    parser.add_argument(
        "--max-products-per-category",
        type=int,
        default=0,
        help="Optional limit on products per category (0 = all).",
    )
    parser.add_argument(
        "--page-size",
        type=int,
        default=50,
        help="Products list page size.",
    )
    parser.add_argument(
        "--timeout-sec",
        type=int,
        default=120,
        help="How long to wait for anti-bot page to clear automatically.",
    )
    parser.add_argument(
        "--headed",
        action="store_true",
        help="Run browser in visible mode (recommended).",
    )
    parser.add_argument(
        "--profile-dir",
        default=None,
        help="Persistent browser profile directory outside the repository by default.",
    )
    parser.add_argument(
        "--browser-channel",
        default=None,
        help="Browser channel for Playwright launch, e.g. chrome or msedge.",
    )
    parser.add_argument(
        "--cdp-url",
        default=None,
        help="Connect to an already running Chrome/Edge over CDP.",
    )
    parser.add_argument(
        "--reset-checkpoint",
        action="store_true",
        help="Ignore and overwrite the existing runtime checkpoint.",
    )
    return parser.parse_args(argv)


def resolve_runtime_paths(args: argparse.Namespace) -> tuple[Path, Path, Path]:
    data_root = resolve_data_root(args.data_root)
    output_dir = resolve_data_path(args.output_dir, data_root)
    if args.profile_dir:
        profile_path = Path(args.profile_dir).expanduser().resolve()
    else:
        profile_path = default_browser_profile("pyaterochka")
    checkpoint_path = user_runtime_dir("pyaterochka") / CHECKPOINT_FILE_NAME
    return output_dir, profile_path, checkpoint_path


def load_checkpoint(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {"completed_category_ids": [], "updated_at": None}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {"completed_category_ids": [], "updated_at": None}
    completed = data.get("completed_category_ids") or []
    return {
        "completed_category_ids": [str(x) for x in completed],
        "updated_at": data.get("updated_at"),
        "sap_code": data.get("sap_code"),
        "output_dir": data.get("output_dir"),
    }


def save_checkpoint(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def count_export_on_disk(output_dir: Path) -> tuple[int, int]:
    """Counts what is actually in the export, independent of this run."""
    categories = 0
    products = 0
    for batch_path in sorted(output_dir.glob("*/batch-*.json")):
        categories += 1
        try:
            batch = json.loads(batch_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        if isinstance(batch, dict) and isinstance(batch.get("products"), list):
            products += len(batch["products"])
    return products, categories


def write_manifest(
    output_dir: Path,
    *,
    sap_code: str,
    city_id: str,
    product_count: int,
    category_count: int,
    failed_category_count: int,
) -> None:
    on_disk_products, on_disk_categories = count_export_on_disk(output_dir)
    manifest = {
        "source": "5ka-catalog-export",
        "cityId": city_id,
        "sap_code": sap_code,
        "fetchedAt": utc_now_iso(),
        "productCount": on_disk_products,
        "categoryCount": on_disk_categories,
        "writtenThisRun": {"productCount": product_count, "categoryCount": category_count},
        "failedCategoryCount": failed_category_count,
    }
    (output_dir / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


async def fetch_all_plus_for_category(page, sap_code: str, category_id: str, page_size: int, max_products: int) -> list[str]:
    page_no = 1
    plus: list[str] = []
    while True:
        url = PRODUCTS_LIST_API_TEMPLATE.format(
            sap=sap_code,
            category_id=category_id,
            page=page_no,
            limit=page_size,
        )
        response = await browser_fetch_json(page, url)
        if not response["ok"]:
            break
        batch = extract_product_plus(response["payload"])
        if not batch:
            break
        for plu in batch:
            if plu not in plus:
                plus.append(plu)
            if max_products and len(plus) >= max_products:
                return plus[:max_products]
        if len(batch) < page_size:
            break
        page_no += 1
    return plus


async def main() -> None:
    args = parse_args()
    output_dir, profile_dir, checkpoint_path = resolve_runtime_paths(args)
    output_dir.mkdir(parents=True, exist_ok=True)

    checkpoint = {"completed_category_ids": [], "updated_at": None}
    if not args.reset_checkpoint:
        checkpoint = load_checkpoint(checkpoint_path)
        stored_sap = checkpoint.get("sap_code")
        if stored_sap and stored_sap != args.sap_code:
            print(
                f"Checkpoint SAP {stored_sap} differs from --sap-code {args.sap_code}; "
                "starting a fresh completed-category list for this store."
            )
            checkpoint["completed_category_ids"] = []
        elif checkpoint.get("output_dir") and checkpoint["output_dir"] != str(output_dir):
            # Completed ids refer to files under the previous directory; reusing
            # them here would skip every category and write an empty manifest.
            print(
                f"Checkpoint was written to {checkpoint['output_dir']} but this run writes to {output_dir}; "
                "re-fetching every category."
            )
            checkpoint["completed_category_ids"] = []

    completed = set(checkpoint.get("completed_category_ids") or [])
    failed_category_ids: list[str] = []

    async with async_playwright() as p:
        browser = None
        if args.cdp_url:
            browser = await p.chromium.connect_over_cdp(args.cdp_url)
            if browser.contexts:
                context = browser.contexts[0]
            else:
                context = await browser.new_context()
            page = context.pages[0] if context.pages else await context.new_page()
        else:
            profile_dir.mkdir(parents=True, exist_ok=True)
            launch_kwargs: dict[str, Any] = {
                "user_data_dir": str(profile_dir),
                "headless": not args.headed,
            }
            if args.browser_channel:
                launch_kwargs["channel"] = args.browser_channel
            context = await p.chromium.launch_persistent_context(**launch_kwargs)
            page = await context.new_page()

        print(f"Opening storefront: {STOREFRONT_URL}")
        await page.goto(STOREFRONT_URL, wait_until="domcontentloaded", timeout=90000)
        usable = await wait_until_page_usable(page, timeout_sec=args.timeout_sec)
        if not usable and args.headed:
            print("\nAnti-bot page still active. Solve it in the browser, then press Enter.")
            input()
            await page.wait_for_timeout(1500)

        delivery = await get_delivery_panel_store(page)
        categories_response = await browser_fetch_json(
            page,
            CATEGORIES_API_TEMPLATE.format(sap=args.sap_code),
        )
        if not categories_response["ok"]:
            raise RuntimeError(
                f"Failed to fetch categories for SAP {args.sap_code}: HTTP {categories_response['status']}"
            )

        categories = flatten_categories(categories_response["payload"])
        if args.max_categories > 0:
            categories = categories[: args.max_categories]
        if not categories:
            # A successful response that flattens to nothing is API schema
            # drift, not an empty store; writing a manifest here would make a
            # broken export indistinguishable from a complete one.
            raise RuntimeError(
                f"Category response for SAP {args.sap_code} contained no categories; "
                "the export API shape has probably changed."
            )
        print(f"Found {len(categories)} categories (completed previously: {len(completed)})")

        exported_products = 0
        exported_categories = 0
        for category in categories:
            category_id = category["id"]
            if category_id in completed:
                print(f"Skip completed category {category_id} ({category['name']})")
                continue

            plus = await fetch_all_plus_for_category(
                page,
                args.sap_code,
                category_id,
                page_size=args.page_size,
                max_products=args.max_products_per_category,
            )
            print(f"Category {category['name']}: {len(plus)} products")

            products: list[dict[str, Any]] = []
            for plu in plus:
                detail = await browser_fetch_json(
                    page,
                    PRODUCT_DETAIL_API_TEMPLATE.format(sap=args.sap_code, plu=plu),
                )
                envelope = {
                    "status": detail["status"],
                    "ok": detail["ok"],
                    "url": detail["url"],
                    "payload": detail["payload"] if isinstance(detail["payload"], dict) else {"raw": detail["payload"]},
                    "sap_code": args.sap_code,
                    "source_page_url": f"https://5ka.ru/product/item--{plu}/",
                    "delivery_panel_store": delivery,
                }
                products.append(envelope)

            failed = [envelope["url"] for envelope in products if not envelope["ok"]]
            if failed:
                # Completion is gated on every detail having succeeded: a
                # partially failed category must be retried on the next run
                # rather than skipped forever.
                failed_category_ids.append(category_id)
                print(f"Category {category['name']}: {len(failed)} product fetches failed; leaving it incomplete")
                continue

            category_dir = output_dir / category["slug"]
            category_dir.mkdir(parents=True, exist_ok=True)
            batch = {
                "source": "5ka-catalog-export",
                "fetched_at": utc_now_iso(),
                "sap_code": args.sap_code,
                "category": category,
                "products": products,
            }
            batch_path = category_dir / "batch-001.json"
            batch_path.write_text(json.dumps(batch, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

            exported_categories += 1
            exported_products += len(products)
            completed.add(category_id)
            save_checkpoint(
                checkpoint_path,
                {
                    "completed_category_ids": sorted(completed),
                    "updated_at": utc_now_iso(),
                    "sap_code": args.sap_code,
                    "output_dir": str(output_dir),
                    "city_id": args.city_id,
                },
            )

        write_manifest(
            output_dir,
            sap_code=args.sap_code,
            city_id=args.city_id,
            product_count=exported_products,
            category_count=exported_categories,
            failed_category_count=len(failed_category_ids),
        )
        print(f"Done. Export directory: {output_dir}")
        print(f"Categories written this run: {exported_categories}; products: {exported_products}")
        print(f"Checkpoint: {checkpoint_path}")

        if not args.cdp_url:
            await context.close()

    if failed_category_ids:
        print(
            "Incomplete export: "
            f"{len(failed_category_ids)} category/categories had failed product fetches "
            f"and were left unchecked: {', '.join(failed_category_ids)}"
        )
        raise SystemExit(1)


if __name__ == "__main__":
    asyncio.run(main())
