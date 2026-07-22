import argparse
import asyncio
import json
import sys
from pathlib import Path
from typing import Any, Sequence


if __package__ in (None, ""):
    repository_path = str(Path(__file__).resolve().parent.parent)
    if repository_path not in sys.path:
        sys.path.insert(0, repository_path)

from smartfood_paths import default_browser_profile, resolve_data_path, resolve_data_root

from playwright.async_api import Error as PlaywrightError
from playwright.async_api import async_playwright


PRODUCT_URL_TEMPLATE = "https://5ka.ru/product/{slug}--{plu}/"
CATALOG_API_TEMPLATE = (
    "https://5d.5ka.ru/api/catalog/v2/stores/{sap}/products/{plu}"
    "?mode=store&include_restrict=true"
)
DEFAULT_OUTPUT = Path("pyaterochka") / "product_result.json"


async def wait_until_page_usable(page, timeout_sec: int) -> bool:
    """
    Wait until page stops being anti-bot interstitial.
    """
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


async def fetch_product_json(page, sap_code: str, plu: str) -> dict[str, Any]:
    url = CATALOG_API_TEMPLATE.format(sap=sap_code, plu=plu)
    result = await page.evaluate(
        """async ({ url }) => {
            const response = await fetch(url, {
                method: 'GET',
                credentials: 'include',
                headers: {
                    'accept': 'application/json, text/plain, */*',
                },
            });
            const text = await response.text();
            return {
                status: response.status,
                ok: response.ok,
                text,
            };
        }""",
        {"url": url},
    )
    try:
        payload = json.loads(result["text"])
    except json.JSONDecodeError:
        payload = {"raw": result["text"]}
    return {
        "status": result["status"],
        "ok": result["ok"],
        "url": url,
        "payload": payload,
    }


async def find_sap_by_coords(page, lon: float, lat: float) -> str | None:
    url = f"https://5d.5ka.ru/api/orders/v1/orders/stores/?lon={lon}&lat={lat}"
    response = await page.request.get(
        url,
        headers={"accept": "application/json, text/plain, */*"},
    )
    if not response.ok:
        return None
    try:
        payload = await response.json()
    except Exception:
        return None
    if isinstance(payload, dict):
        if payload.get("sapCode"):
            return str(payload["sapCode"])
        selected = payload.get("selectedStore") or {}
        if selected.get("sapCode"):
            return str(selected["sapCode"])
        stores = payload.get("stores") or payload.get("results") or []
        if stores and isinstance(stores[0], dict) and stores[0].get("sapCode"):
            return str(stores[0]["sapCode"])
    return None


async def wait_for_sap_code(page, timeout_sec: int) -> tuple[str | None, dict[str, Any] | None]:
    total_ms = timeout_sec * 1000
    step_ms = 2000
    waited = 0
    while waited <= total_ms:
        delivery = await get_delivery_panel_store(page)
        if delivery:
            selected_store = delivery.get("selectedStore") or {}
            sap_code = selected_store.get("sapCode")
            if sap_code:
                return str(sap_code), delivery
        try:
            await page.wait_for_timeout(step_ms)
        except PlaywrightError:
            print("Browser page was closed before store selection was detected.")
            return None, None
        waited += step_ms
    return None, None


def parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Fetch a single 5ka product (debug utility). "
            "Canonical multi-product ingest input is pyaterochka/out from fetch_catalog.py."
        )
    )
    parser.add_argument("--plu", required=True, help="Product PLU, e.g. 3403476")
    parser.add_argument(
        "--slug",
        default="product",
        help="Slug part for product URL. Can be any valid product page slug.",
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
        "--output",
        default=str(DEFAULT_OUTPUT),
        help=(
            "Output JSON path, relative to --data-root when not absolute. "
            "This single-file artifact is not the default ingest source; use fetch_catalog.py / pyaterochka/out."
        ),
    )
    parser.add_argument(
        "--data-root",
        default=None,
        help=(
            "Logical data root. Defaults to SMARTFOOD_DATA_ROOT or the repository root."
        ),
    )
    parser.add_argument(
        "--profile-dir",
        default=None,
        help=(
            "Persistent browser profile directory. Defaults to a per-user location "
            "outside the repository."
        ),
    )
    parser.add_argument(
        "--browser-channel",
        default=None,
        help=(
            "Browser channel for Playwright launch, e.g. chrome or msedge. "
            "Using a real installed browser can reduce anti-bot false positives."
        ),
    )
    parser.add_argument(
        "--cdp-url",
        default=None,
        help=(
            "Connect to an already running Chrome/Edge over CDP, e.g. "
            "http://127.0.0.1:9222. This lets the script use your real browser session."
        ),
    )
    parser.add_argument(
        "--sap-code",
        default=None,
        help=(
            "Store SAP code. If provided, script skips DeliveryPanelStore lookup "
            "and calls catalog API directly."
        ),
    )
    parser.add_argument(
        "--lon",
        type=float,
        default=None,
        help="Longitude for store auto-detection fallback.",
    )
    parser.add_argument(
        "--lat",
        type=float,
        default=None,
        help="Latitude for store auto-detection fallback.",
    )
    parser.add_argument(
        "--no-interactive-store",
        action="store_true",
        help="Do not wait for manual address/store selection in browser.",
    )
    return parser.parse_args(argv)


def resolve_runtime_paths(args: argparse.Namespace) -> tuple[Path, Path]:
    """Resolve output and profile locations without depending on ``Path.cwd()``."""

    data_root = resolve_data_root(args.data_root)
    output_path = resolve_data_path(args.output, data_root)
    if args.profile_dir:
        profile_path = Path(args.profile_dir).expanduser().resolve()
    else:
        profile_path = default_browser_profile("pyaterochka")
    return output_path, profile_path


async def main() -> None:
    args = parse_args()
    output_path, profile_dir = resolve_runtime_paths(args)
    product_url = PRODUCT_URL_TEMPLATE.format(slug=args.slug, plu=args.plu)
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

        print(f"Opening: {product_url}")
        await page.goto(product_url, wait_until="domcontentloaded", timeout=90000)

        usable = await wait_until_page_usable(page, timeout_sec=args.timeout_sec)
        if not usable and args.headed:
            print(
                "\nAnti-bot page still active. "
                "Please solve it manually in browser, then press Enter here."
            )
            input()
            await page.wait_for_timeout(1500)

        delivery = await get_delivery_panel_store(page)
        sap_code = args.sap_code
        if not sap_code and delivery:
            selected_store = delivery.get("selectedStore") or {}
            sap_code = selected_store.get("sapCode")
        if not sap_code and args.lon is not None and args.lat is not None:
            sap_code = await find_sap_by_coords(page, args.lon, args.lat)
        interactive_browser = args.headed or bool(args.cdp_url)
        if not sap_code and interactive_browser and not args.no_interactive_store:
            print(
                "\nSAP code is not available yet.\n"
                "In the opened browser select delivery address/store on 5ka.ru.\n"
                "The script will wait until the site writes selected store to localStorage."
            )
            sap_code, delivery = await wait_for_sap_code(page, timeout_sec=300)
        if not sap_code:
            raise RuntimeError(
                "SAP code not found. Provide --sap-code explicitly, or open 5ka, "
                "select delivery store/address, or pass --lon/--lat for autodetect."
            )

        result = await fetch_product_json(page, sap_code=sap_code, plu=args.plu)
        result["sap_code"] = sap_code
        result["delivery_panel_store"] = delivery
        result["source_page_url"] = page.url

        output_path.parent.mkdir(parents=True, exist_ok=True)
        with output_path.open("w", encoding="utf-8") as f:
            json.dump(result, f, ensure_ascii=False, indent=2)

        print(f"Done. Saved result to: {output_path}")
        print(f"HTTP status: {result['status']}")
        if not args.cdp_url:
            await context.close()


if __name__ == "__main__":
    asyncio.run(main())
