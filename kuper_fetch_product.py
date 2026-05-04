import argparse
import asyncio
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from playwright.async_api import Error as PlaywrightError
from playwright.async_api import async_playwright


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Fetch Kuper product page and save universal product observation JSON."
    )
    parser.add_argument("--url", required=True, help="Full Kuper product URL.")
    parser.add_argument(
        "--output",
        default="kuper_product_result.json",
        help="Path to output JSON file.",
    )
    parser.add_argument(
        "--headed",
        action="store_true",
        help="Run browser in visible mode.",
    )
    parser.add_argument(
        "--timeout-sec",
        type=int,
        default=90,
        help="Max wait time for product page readiness.",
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
    return parser.parse_args()


def extract_external_id(url: str) -> str | None:
    path = urlparse(url).path
    match = re.search(r"/products/(\d+)", path)
    return match.group(1) if match else None


async def wait_for_page_ready(page, timeout_sec: int) -> None:
    deadline_ms = timeout_sec * 1000
    elapsed_ms = 0
    step_ms = 1500
    while elapsed_ms <= deadline_ms:
        try:
            state = await page.evaluate(
                """() => {
                    const bodyText = document.body?.innerText || "";
                    const hasH1 = Boolean(document.querySelector("h1"));
                    const hasLdJson = document.querySelectorAll('script[type="application/ld+json"]').length > 0;
                    const hasNextData = Boolean(document.querySelector("#__NEXT_DATA__"));
                    const antiBot = /доступ|провер|bot|captcha/i.test(bodyText);
                    return { hasH1, hasLdJson, hasNextData, antiBot };
                }"""
            )
        except PlaywrightError:
            # Page may navigate during anti-bot redirects; retry on next loop.
            await page.wait_for_timeout(step_ms)
            elapsed_ms += step_ms
            continue
        if (state["hasH1"] or state["hasLdJson"] or state["hasNextData"]) and not state["antiBot"]:
            return
        await page.wait_for_timeout(step_ms)
        elapsed_ms += step_ms


async def detect_antibot(page) -> bool:
    # During anti-bot redirects page context may be recreated frequently.
    # Retry a few times instead of failing the whole category run.
    attempts = 6
    for idx in range(attempts):
        try:
            state = await page.evaluate(
                """() => {
                    const bodyText = (document.body?.innerText || "").toLowerCase();
                    const titleText = (document.title || "").toLowerCase();
                    return (
                        bodyText.includes("отключите vpn") ||
                        bodyText.includes("captcha") ||
                        bodyText.includes("службу поддержки") ||
                        titleText.includes("доступ")
                    );
                }"""
            )
            return bool(state)
        except PlaywrightError:
            if idx >= attempts - 1:
                # Keep the run alive; caller will continue readiness/anti-bot flow.
                return False
            await page.wait_for_timeout(500)
    return False


async def extract_page_data(page, source_url: str) -> dict[str, Any]:
    return await page.evaluate(
        """({ sourceUrl }) => {
            const getText = (selectors) => {
                for (const selector of selectors) {
                    const el = document.querySelector(selector);
                    if (el && el.textContent) {
                        const t = el.textContent.trim();
                        if (t) return t;
                    }
                }
                return null;
            };

            const getAllTexts = (selectors) => {
                for (const selector of selectors) {
                    const nodes = Array.from(document.querySelectorAll(selector));
                    const vals = nodes
                        .map(n => (n.textContent || "").trim())
                        .filter(Boolean);
                    if (vals.length) return vals;
                }
                return [];
            };

            const parsePrice = (value) => {
                if (!value) return null;
                const normalized = value
                    .replace(/\\u00A0/g, " ")
                    .replace(/,/g, ".")
                    .replace(/[^\\d. ]/g, "")
                    .trim()
                    .replace(/\\s+/g, "");
                if (!normalized) return null;
                const num = Number.parseFloat(normalized);
                return Number.isFinite(num) ? num : null;
            };

            const h1 = getText(["h1"]);
            const title = document.title || null;

            const description = getText([
                '[data-testid*="description"]',
                '[class*="description"]',
                '[itemprop="description"]'
            ]);

            const ingredientsText = getText([
                '[data-testid*="ingredients"]',
                '[class*="ingredients"]',
                'section:has(h2) p',
                'div:has(> h2) p'
            ]);

            const brand = getText([
                '[data-testid*="brand"]',
                '[class*="brand"]',
                '[itemprop="brand"]'
            ]);

            const weight = getText([
                '[data-testid*="weight"]',
                '[class*="weight"]',
                '[class*="volume"]'
            ]);

            const categories = getAllTexts([
                'nav[aria-label*="breadcrumb"] a',
                '[class*="breadcrumb"] a'
            ]);

            const imageUrls = Array.from(document.querySelectorAll("img"))
                .map((img) => img.currentSrc || img.src || "")
                .filter(Boolean)
                .filter((url) => /^https?:\\/\\//.test(url));

            const uniqueImages = [...new Set(imageUrls)].slice(0, 20);

            const priceText = getText([
                '[data-testid*="price"]',
                '[class*="price"]',
                '[itemprop="price"]'
            ]);
            const oldPriceText = getText([
                '[data-testid*="old-price"]',
                '[class*="oldPrice"]',
                '[class*="old-price"]'
            ]);

            const ldJsonRaw = Array.from(document.querySelectorAll('script[type="application/ld+json"]'))
                .map((s) => s.textContent || "")
                .filter(Boolean);
            const ldJson = ldJsonRaw.map((txt) => {
                try {
                    return JSON.parse(txt);
                } catch (_e) {
                    return { raw: txt };
                }
            });

            let nextData = null;
            const nextDataRaw = document.querySelector("#__NEXT_DATA__")?.textContent || null;
            if (nextDataRaw) {
                try {
                    nextData = JSON.parse(nextDataRaw);
                } catch (_e) {
                    nextData = { raw: nextDataRaw };
                }
            }

            const bodySample = (document.body?.innerText || "").slice(0, 8000);

            const externalIdMatch = sourceUrl.match(/\\/products\\/(\\d+)/);
            const externalId = externalIdMatch ? externalIdMatch[1] : null;

            return {
                fields: {
                    title,
                    h1,
                    name: h1 || title,
                    brand,
                    weight,
                    description,
                    ingredients_text: ingredientsText,
                    categories,
                    images: uniqueImages,
                    price_text: priceText,
                    old_price_text: oldPriceText,
                    price: parsePrice(priceText),
                    old_price: parsePrice(oldPriceText),
                    availability: null,
                    external_id: externalId
                },
                raw: {
                    html_fields: {
                        title,
                        h1,
                        price_text: priceText,
                        old_price_text: oldPriceText,
                        description,
                        ingredients_text: ingredientsText,
                        brand,
                        weight
                    },
                    embedded_json: {
                        ld_json: ldJson,
                        next_data: nextData
                    },
                    body_sample: bodySample
                }
            };
        }""",
        {"sourceUrl": source_url},
    )


def build_universal_payload(url: str, extracted: dict[str, Any]) -> dict[str, Any]:
    fields = extracted.get("fields", {})
    now = datetime.now(timezone.utc).isoformat()

    return {
        "source": {
            "retailer": "kuper",
            "url": url,
            "external_id": fields.get("external_id") or extract_external_id(url),
            "fetched_at": now,
        },
        "product": {
            "name": fields.get("name"),
            "brand": fields.get("brand"),
            "weight": fields.get("weight"),
            "barcode": None,
            "description": fields.get("description"),
            "ingredients_text": fields.get("ingredients_text"),
            "nutrition": {},
            "images": fields.get("images", []),
            "categories": fields.get("categories", []),
        },
        "offer": {
            "price": fields.get("price"),
            "old_price": fields.get("old_price"),
            "currency": "RUB",
            "availability": fields.get("availability"),
        },
        "raw": extracted.get("raw", {}),
    }


async def main() -> None:
    args = parse_args()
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

        print(f"Opening: {args.url}")
        await page.goto(args.url, wait_until="domcontentloaded", timeout=120000)
        await wait_for_page_ready(page, timeout_sec=args.timeout_sec)
        await page.wait_for_timeout(2000)
        if await detect_antibot(page):
            interactive_browser = args.headed or bool(args.cdp_url)
            if interactive_browser:
                print(
                    "\nKuper anti-bot page detected (likely VPN / bot protection).\n"
                    "Please complete verification or open the actual product page in the browser,\n"
                    "then press Enter here to continue."
                )
                input()
                await page.wait_for_timeout(2500)
            if await detect_antibot(page):
                raise RuntimeError(
                    "Kuper anti-bot page is still active. Unable to parse product fields yet."
                )

        extracted = await extract_page_data(page, source_url=args.url)
        result = build_universal_payload(args.url, extracted)

        with open(args.output, "w", encoding="utf-8") as f:
            json.dump(result, f, ensure_ascii=False, indent=2)

        print(f"Done. Saved result to: {args.output}")
        print(f"External ID: {result['source']['external_id']}")
        print(f"Name: {result['product']['name']}")

        if not args.cdp_url:
            await context.close()


if __name__ == "__main__":
    asyncio.run(main())
