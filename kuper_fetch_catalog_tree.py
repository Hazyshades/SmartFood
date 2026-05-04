import argparse
import asyncio
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from playwright.async_api import TimeoutError as PlaywrightTimeoutError
from playwright.async_api import async_playwright

from kuper_fetch_product import detect_antibot, wait_for_page_ready


SEED_URL = "https://kuper.ru/categories/ovoshchi-frukti?retailer=5ka&page=1"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Fetch exact Kuper products catalog tree (top categories + subcategories)."
    )
    parser.add_argument(
        "--cdp-url",
        default="http://127.0.0.1:9222",
        help="Existing Edge/Chrome CDP URL.",
    )
    parser.add_argument(
        "--seed-url",
        default=SEED_URL,
        help="Any Kuper products category URL where __NEXT_DATA__ is available.",
    )
    parser.add_argument(
        "--output-json",
        default="kuper_catalog_tree.json",
        help="Output JSON path.",
    )
    parser.add_argument(
        "--output-md",
        default="kuper_catalog_tree.md",
        help="Output markdown path.",
    )
    return parser.parse_args()


def iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def slug_tail(raw_slug: str) -> str:
    return raw_slug.strip("/").split("/")[-1] if raw_slug else ""


async def resolve_antibot(page) -> None:
    if not await detect_antibot(page):
        return
    print(
        "\nKuper anti-bot page detected.\n"
        "Complete verification in browser, then press Enter to continue."
    )
    input()
    await page.wait_for_timeout(2000)
    if await detect_antibot(page):
        raise RuntimeError("Anti-bot still active after manual verification.")


def build_payload(raw_categories: list[dict[str, Any]], seed_url: str) -> dict[str, Any]:
    products_root = None
    for row in raw_categories:
        if row.get("name") == "Продукты":
            products_root = row
            break
    if products_root is None:
        raise ValueError("Категория 'Продукты' не найдена в дереве каталога.")

    top_rows: list[dict[str, Any]] = []
    for top in products_root.get("children") or []:
        top_children = top.get("children") or []
        top_rows.append(
            {
                "name": top.get("name"),
                "slug": slug_tail(top.get("slug", "")),
                "raw_slug": top.get("slug", ""),
                "subcategories": [
                    {
                        "name": sub.get("name"),
                        "slug": slug_tail(sub.get("slug", "")),
                        "raw_slug": sub.get("slug", ""),
                    }
                    for sub in top_children
                ],
            }
        )

    return {
        "source": {
            "retailer": "kuper",
            "checked_at": iso_now(),
            "seed_url": seed_url,
            "method": "__NEXT_DATA__.props.pageProps.reactQueryDehydratedState.queries[10].state.data.categories",
        },
        "summary": {
            "top_categories": len(top_rows),
            "subcategories_total": sum(len(x["subcategories"]) for x in top_rows),
        },
        "products_root": {
            "name": products_root.get("name"),
            "slug": slug_tail(products_root.get("slug", "")),
            "raw_slug": products_root.get("slug", ""),
        },
        "top_categories": top_rows,
    }


def write_markdown(path: Path, payload: dict[str, Any]) -> None:
    lines = [
        "# Kuper: категории и подразделы (точная проверка)",
        "",
        f"Проверено: `{payload['source']['checked_at']}`.",
        f"Источник: `{payload['source']['seed_url']}`.",
        f"Метод: `{payload['source']['method']}`.",
        "",
        f"Верхнеуровневых категорий: **{payload['summary']['top_categories']}**.",
        f"Всего подразделов: **{payload['summary']['subcategories_total']}**.",
        "",
    ]
    for top in payload["top_categories"]:
        lines.append(f"## {top['name']} (`{top['slug']}`)")
        lines.append("")
        if not top["subcategories"]:
            lines.append("- Нет подразделов")
        else:
            for sub in top["subcategories"]:
                lines.append(f"- {sub['name']} (`{sub['slug']}`)")
        lines.append("")

    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


async def main() -> None:
    args = parse_args()
    output_json = Path(args.output_json).resolve()
    output_md = Path(args.output_md).resolve()

    async with async_playwright() as p:
        browser = await p.chromium.connect_over_cdp(args.cdp_url)
        context = browser.contexts[0] if browser.contexts else await browser.new_context()
        page = context.pages[0] if context.pages else await context.new_page()

        try:
            await page.goto(args.seed_url, wait_until="domcontentloaded", timeout=120000)
        except PlaywrightTimeoutError:
            pass
        await wait_for_page_ready(page, timeout_sec=120)
        await page.wait_for_timeout(1200)
        await resolve_antibot(page)

        raw_categories = await page.evaluate(
            """() => {
                const nextData = window.__NEXT_DATA__ || {};
                const queries = nextData?.props?.pageProps?.reactQueryDehydratedState?.queries || [];
                return queries?.[10]?.state?.data?.categories || [];
            }"""
        )

    payload = build_payload(raw_categories, args.seed_url)
    output_json.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    write_markdown(output_md, payload)
    print(f"Saved JSON: {output_json}")
    print(f"Saved MD: {output_md}")


if __name__ == "__main__":
    asyncio.run(main())
