import argparse
import asyncio
import json
import random
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urljoin, urlparse

from playwright.async_api import Error as PlaywrightError
from playwright.async_api import Page, TimeoutError as PlaywrightTimeoutError, async_playwright

from kuper_fetch_product import (
    build_universal_payload,
    detect_antibot,
    extract_page_data,
    wait_for_page_ready,
)


PRODUCT_PATH_RE = re.compile(r"^/products/\d+")
ANTIBOT_EXIT_CODE = 75


class AntiBotDetectedError(RuntimeError):
    pass


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Fetch Kuper category listing with safe throttling and optional product details."
    )
    parser.add_argument("--url", required=True, help="Full Kuper category URL.")
    parser.add_argument(
        "--output",
        default="kuper_category_result.json",
        help="Path to output JSON file.",
    )
    parser.add_argument(
        "--resume-file",
        default="kuper_category_resume.json",
        help="Path to resume state JSON file.",
    )
    parser.add_argument(
        "--profile-dir",
        default=".kuper_browser_profile",
        help="Persistent browser profile directory for Playwright mode.",
    )
    parser.add_argument(
        "--browser-channel",
        default=None,
        help="Browser channel for Playwright launch, e.g. chrome or msedge.",
    )
    parser.add_argument(
        "--cdp-url",
        default=None,
        help="Connect to existing browser over CDP, e.g. http://127.0.0.1:9222.",
    )
    parser.add_argument(
        "--headed",
        action="store_true",
        help="Run browser in visible mode.",
    )
    parser.add_argument(
        "--timeout-sec",
        type=int,
        default=120,
        help="Max wait time for category page readiness.",
    )
    parser.add_argument(
        "--max-products",
        type=int,
        default=200,
        help="Max number of products to collect.",
    )
    parser.add_argument(
        "--delay-sec",
        type=float,
        default=3.0,
        help="Base delay between actions in seconds.",
    )
    parser.add_argument(
        "--jitter-sec",
        type=float,
        default=1.2,
        help="Random extra delay [0..jitter] seconds.",
    )
    parser.add_argument(
        "--max-scrolls",
        type=int,
        default=120,
        help="Max number of category scroll steps.",
    )
    parser.add_argument(
        "--fetch-details",
        action="store_true",
        help="Open each collected product page and extract universal payload.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Collect URLs only, skip product page extraction.",
    )
    parser.add_argument(
        "--recursive",
        action="store_true",
        help="Also parse discovered child category URLs.",
    )
    parser.add_argument(
        "--antibot-mode",
        choices=["manual", "wait", "exit"],
        default="manual",
        help=(
            "How to handle Kuper anti-bot page: manual waits for Enter, "
            "wait sleeps and rechecks, exit stops with a retryable exit code."
        ),
    )
    parser.add_argument(
        "--antibot-wait-sec",
        type=float,
        default=300.0,
        help="Sleep duration between anti-bot checks for wait mode.",
    )
    parser.add_argument(
        "--antibot-checks",
        type=int,
        default=3,
        help="Max anti-bot checks before failing in manual/wait modes.",
    )
    return parser.parse_args()


def iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def extract_external_id(url: str) -> str | None:
    match = re.search(r"/products/(\d+)", url)
    return match.group(1) if match else None


def normalize_url(base_url: str, href: str) -> str:
    return urljoin(base_url, href.split("?")[0].split("#")[0])


def load_resume(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {
            "created_at": iso_now(),
            "processed_categories": [],
            "product_urls": [],
            "details_done": [],
        }
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return {
            "created_at": iso_now(),
            "processed_categories": [],
            "product_urls": [],
            "details_done": [],
        }


def save_resume(path: Path, data: dict[str, Any]) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


async def human_delay(base: float, jitter: float) -> None:
    wait_sec = max(0.0, base + random.uniform(0.0, max(0.0, jitter)))
    await asyncio.sleep(wait_sec)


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
        raise AntiBotDetectedError(
            f"Kuper anti-bot page detected. Exit code {ANTIBOT_EXIT_CODE} is retryable."
        )

    if mode == "manual" and not interactive_browser:
        mode = "wait"

    max_checks = max(1, max_checks)
    for attempt in range(1, max_checks + 1):
        if mode == "manual":
            print(
                "\nKuper anti-bot page detected.\n"
                f"Attempt {attempt}/{max_checks}: complete verification in browser, "
                "then press Enter to continue."
            )
            input()
            await page.wait_for_timeout(2500)
        else:
            sleep_ms = int(max(1.0, wait_sec) * 1000)
            print(
                "\nKuper anti-bot page detected.\n"
                f"Attempt {attempt}/{max_checks}: waiting {wait_sec:.0f}s before retry.",
                flush=True,
            )
            await page.wait_for_timeout(sleep_ms)
            try:
                await page.reload(wait_until="domcontentloaded", timeout=120000)
            except PlaywrightTimeoutError:
                print("Reload timeout reached, continuing with current page state...")
            await page.wait_for_timeout(2500)

        if not await detect_antibot(page):
            return

    raise RuntimeError(
        "Kuper anti-bot page is still active after retries. Retry later or use real browser/CDP."
    )


async def read_category_meta(page: Page) -> dict[str, Any]:
    return await page.evaluate(
        """() => {
            const getText = (el) => (el && el.textContent ? el.textContent.trim() : null);
            const h1 = getText(document.querySelector("h1"));
            const breadcrumbs = Array.from(
                document.querySelectorAll('nav[aria-label*="breadcrumb"] a, [class*="breadcrumb"] a')
            )
                .map((x) => (x.textContent || "").trim())
                .filter(Boolean);
            return {
                h1,
                breadcrumbs,
                title: document.title || null,
                url: location.href
            };
        }"""
    )


async def collect_product_cards(
    page: Page,
    base_url: str,
    max_products: int,
    max_scrolls: int,
    delay_sec: float,
    jitter_sec: float,
) -> list[dict[str, Any]]:
    items_by_url: dict[str, dict[str, Any]] = {}
    same_count_rounds = 0
    prev_count = 0

    for scroll_idx in range(max_scrolls):
        batch = await page.evaluate(
            """({ baseUrl }) => {
                const toAbsolute = (href) => {
                    try {
                        return new URL(href, baseUrl).toString().split("?")[0].split("#")[0];
                    } catch (_e) {
                        return null;
                    }
                };
                const normalizePrice = (text) => (text || "").replace(/\\s+/g, " ").trim() || null;
                const anchors = Array.from(document.querySelectorAll('a[href*="/products/"]'));
                const rows = [];
                for (const a of anchors) {
                    const href = a.getAttribute("href") || "";
                    const productUrl = toAbsolute(href);
                    if (!productUrl) continue;
                    const card = a.closest("article, li, div") || a.parentElement || a;
                    const cardText = (card?.innerText || "").trim().slice(0, 600);
                    const img = card?.querySelector("img");
                    const image = img?.currentSrc || img?.src || null;
                    const heading = card?.querySelector("h2, h3, [data-testid*='title'], [class*='title']");
                    const name = heading?.textContent?.trim() || a.textContent?.trim() || null;
                    const priceNodes = Array.from(card?.querySelectorAll('[class*="price"], [data-testid*="price"]') || []);
                    const prices = priceNodes
                        .map((n) => normalizePrice(n.textContent || ""))
                        .filter(Boolean);
                    rows.push({
                        product_url: productUrl,
                        external_id: (productUrl.match(/\\/products\\/(\\d+)/) || [null, null])[1],
                        name,
                        price_text: prices[0] || null,
                        old_price_text: prices[1] || null,
                        image,
                        card_text: cardText,
                    });
                }
                return rows;
            }""",
            {"baseUrl": base_url},
        )

        for item in batch:
            product_url = item.get("product_url")
            if not product_url:
                continue
            parsed = urlparse(product_url)
            if parsed.netloc != "kuper.ru":
                continue
            if not PRODUCT_PATH_RE.match(parsed.path):
                continue
            if product_url not in items_by_url:
                items_by_url[product_url] = item
            if len(items_by_url) >= max_products:
                return list(items_by_url.values())

        curr_count = len(items_by_url)
        print(f"Scroll {scroll_idx + 1}/{max_scrolls}: collected {curr_count} product URLs")
        if curr_count == prev_count:
            same_count_rounds += 1
        else:
            same_count_rounds = 0
            prev_count = curr_count

        if same_count_rounds >= 8:
            break

        await page.mouse.wheel(0, 2200)
        await human_delay(delay_sec, jitter_sec)

    return list(items_by_url.values())


async def discover_child_categories(page: Page, base_url: str) -> list[str]:
    urls = await page.evaluate(
        """({ baseUrl }) => {
            const out = new Set();
            const links = Array.from(document.querySelectorAll('a[href*="/categories/"]'));
            for (const link of links) {
                const href = link.getAttribute("href");
                if (!href) continue;
                try {
                    const full = new URL(href, baseUrl).toString().split("?")[0].split("#")[0];
                    out.add(full);
                } catch (_e) {}
            }
            return Array.from(out);
        }""",
        {"baseUrl": base_url},
    )
    return [u for u in urls if "/categories/" in u and "kuper.ru" in u]


async def ensure_category_ready(
    page: Page,
    url: str,
    timeout_sec: int,
    interactive_browser: bool,
    antibot_mode: str,
    antibot_wait_sec: float,
    antibot_checks: int,
) -> None:
    print(f"Opening category: {url}")
    last_err: Exception | None = None
    for attempt in range(1, 4):
        try:
            await page.goto(url, wait_until="domcontentloaded", timeout=120000)
            last_err = None
            break
        except PlaywrightTimeoutError:
            # Kuper anti-bot can keep navigation pending for a long time.
            # Continue and let anti-bot flow be handled below.
            print("Navigation timeout reached, continuing with current page state...")
            last_err = None
            break
        except PlaywrightError as exc:
            message = str(exc)
            if "net::ERR_ABORTED" in message or "Execution context was destroyed" in message:
                last_err = exc
                print(
                    f"Navigation interrupted ({attempt}/3): {message}. Retrying...",
                    flush=True,
                )
                await page.wait_for_timeout(1200 * attempt)
                continue
            raise

    if last_err is not None:
        raise last_err
    await wait_for_page_ready(page, timeout_sec=timeout_sec)
    await page.wait_for_timeout(1500)
    await resolve_antibot(
        page,
        interactive_browser=interactive_browser,
        mode=antibot_mode,
        wait_sec=antibot_wait_sec,
        max_checks=antibot_checks,
    )


async def main() -> None:
    args = parse_args()
    start_url = args.url.strip()
    output_path = Path(args.output).resolve()
    resume_path = Path(args.resume_file).resolve()
    resume = load_resume(resume_path)
    resume.setdefault("processed_categories", [])
    resume.setdefault("product_urls", [])
    resume.setdefault("details_done", [])

    async with async_playwright() as p:
        browser = None
        if args.cdp_url:
            browser = await p.chromium.connect_over_cdp(args.cdp_url)
            context = browser.contexts[0] if browser.contexts else await browser.new_context()
            page = context.pages[0] if context.pages else await context.new_page()
        else:
            profile_dir = Path(args.profile_dir).resolve()
            profile_dir.mkdir(parents=True, exist_ok=True)
            launch_kwargs: dict[str, Any] = {
                "user_data_dir": str(profile_dir),
                "headless": not args.headed,
            }
            if args.browser_channel:
                launch_kwargs["channel"] = args.browser_channel
            context = await p.chromium.launch_persistent_context(**launch_kwargs)
            page = await context.new_page()

        interactive_browser = args.headed or bool(args.cdp_url)
        visited_categories: list[str] = []
        queue = [start_url]
        if args.recursive:
            known = set(resume["processed_categories"])
            queue = [u for u in queue if u not in known]

        all_items: dict[str, dict[str, Any]] = {}
        for url in resume["product_urls"]:
            all_items[url] = {
                "product_url": url,
                "external_id": extract_external_id(url),
                "name": None,
                "price_text": None,
                "old_price_text": None,
                "image": None,
                "card_text": None,
            }

        category_summaries: list[dict[str, Any]] = []
        global_meta: dict[str, Any] | None = None
        discovered_category_urls: list[str] = []

        while queue:
            category_url = queue.pop(0)
            if category_url in visited_categories:
                continue
            await ensure_category_ready(
                page,
                category_url,
                timeout_sec=args.timeout_sec,
                interactive_browser=interactive_browser,
                antibot_mode=args.antibot_mode,
                antibot_wait_sec=args.antibot_wait_sec,
                antibot_checks=args.antibot_checks,
            )
            await human_delay(args.delay_sec, args.jitter_sec)
            meta = await read_category_meta(page)
            if global_meta is None:
                global_meta = meta

            items = await collect_product_cards(
                page=page,
                base_url=category_url,
                max_products=args.max_products,
                max_scrolls=args.max_scrolls,
                delay_sec=args.delay_sec,
                jitter_sec=args.jitter_sec,
            )
            for item in items:
                if item["product_url"] not in all_items and len(all_items) >= args.max_products:
                    break
                all_items[item["product_url"]] = item

            visited_categories.append(category_url)
            category_summaries.append(
                {
                    "url": category_url,
                    "name": meta.get("h1"),
                    "title": meta.get("title"),
                    "breadcrumbs": meta.get("breadcrumbs", []),
                    "collected_items": len(items),
                }
            )
            resume["processed_categories"] = sorted(
                set(resume["processed_categories"] + [category_url])
            )
            resume["product_urls"] = sorted(set(list(all_items.keys())))
            save_resume(resume_path, resume)

            if len(all_items) >= args.max_products:
                break

            if args.recursive:
                child_urls = await discover_child_categories(page, base_url=category_url)
                discovered_category_urls.extend(child_urls)
                for child_url in child_urls:
                    if child_url not in visited_categories and child_url not in queue:
                        queue.append(child_url)

        items_out = list(all_items.values())[: args.max_products]
        existing_output = load_resume(output_path)
        existing_details = existing_output.get("details") if isinstance(existing_output, dict) else []
        details: list[dict[str, Any]] = existing_details if isinstance(existing_details, list) else []
        details_done = set(resume["details_done"])
        for detail in details:
            if not isinstance(detail, dict):
                continue
            source = detail.get("source")
            if isinstance(source, dict) and source.get("url"):
                details_done.add(str(source["url"]))

        if args.fetch_details and not args.dry_run:
            for idx, item in enumerate(items_out, start=1):
                product_url = item["product_url"]
                if product_url in details_done:
                    continue
                print(f"[{idx}/{len(items_out)}] Product details: {product_url}")
                await ensure_category_ready(
                    page,
                    product_url,
                    timeout_sec=args.timeout_sec,
                    interactive_browser=interactive_browser,
                    antibot_mode=args.antibot_mode,
                    antibot_wait_sec=args.antibot_wait_sec,
                    antibot_checks=args.antibot_checks,
                )
                extracted = await extract_page_data(page, source_url=product_url)
                details.append(build_universal_payload(product_url, extracted))
                details_done.add(product_url)
                resume["details_done"] = sorted(details_done)
                save_resume(resume_path, resume)
                await human_delay(args.delay_sec, args.jitter_sec)

        result = {
            "source": {
                "retailer": "kuper",
                "category_url": start_url,
                "fetched_at": iso_now(),
                "mode": "listing+details" if (args.fetch_details and not args.dry_run) else "listing",
            },
            "category": {
                "name": (global_meta or {}).get("h1"),
                "breadcrumbs": (global_meta or {}).get("breadcrumbs", []),
                "visited_categories": visited_categories,
                "discovered_categories": sorted(set(discovered_category_urls)),
                "categories": category_summaries,
            },
            "items": items_out,
            "details": details,
            "raw": {
                "dry_run": args.dry_run,
                "fetch_details": args.fetch_details,
                "max_products": args.max_products,
                "max_scrolls": args.max_scrolls,
            },
        }

        output_path.write_text(
            json.dumps(result, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        print(f"Done. Saved category result to: {output_path}")
        print(f"Collected products: {len(items_out)}")
        print(f"Details extracted: {len(details)}")

        if not args.cdp_url:
            await context.close()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except AntiBotDetectedError as exc:
        print(str(exc), flush=True)
        raise SystemExit(ANTIBOT_EXIT_CODE)
