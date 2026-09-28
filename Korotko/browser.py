"""Общие функции браузерного контура Kuper.

В этом модуле нет путей к данным и subprocess-команд. Благодаря этому основной
экспорт не зависит от старых файлов в ``kuper/scripts``.
"""

from __future__ import annotations

import asyncio
import random
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from playwright.async_api import Browser, BrowserContext, Error as PlaywrightError
from playwright.async_api import Page, TimeoutError as PlaywrightTimeoutError


PRODUCT_PATH_RE = re.compile(r"^/products?/[^/?#]+")
ALLOWED_KUPER_HOSTS = {"kuper.ru", "www.kuper.ru", "web.kuper.ru"}
ANTIBOT_EXIT_CODE = 75


class AntiBotDetectedError(RuntimeError):
    """Сигнал для оркестратора: повторить позднее или дать пройти проверку вручную."""


@dataclass(frozen=True)
class ListingResult:
    items: list[dict[str, Any]]
    stop_reason: str
    scrolls: int

    @property
    def is_complete(self) -> bool:
        return self.stop_reason == "end_of_list"


async def human_delay(base: float, jitter: float) -> None:
    seconds = max(0.0, base + random.uniform(0.0, max(0.0, jitter)))
    await asyncio.sleep(seconds)


async def detect_antibot(page: Page) -> bool:
    """Ищет конкретную anti-bot страницу, а не любые слова вроде «проверка»."""
    for attempt in range(4):
        try:
            return bool(
                await page.evaluate(
                    """() => {
                        const text = `${document.title || ""}\n${document.body?.innerText || ""}`.toLowerCase();
                        return (
                            text.includes("отключите vpn") ||
                            text.includes("если вы видите это сообщение") ||
                            text.includes("captcha") ||
                            text.includes("проверка безопасности") ||
                            text.includes("доступ ограничен")
                        );
                    }"""
                )
            )
        except PlaywrightError:
            if attempt == 3:
                return False
            await page.wait_for_timeout(500)
    return False

def _product_key(path: str) -> str | None:
    """Identity used to reject a stale product page.

    The legacy `/products/222-any-slug` surface keys on the numeric id; the
    redesigned `/product/<slug>-<hash>` surface has no id, so the slug is the
    identity there.
    """
    match = re.match(r"^/products?/([^/?#]+)", path)
    if not match:
        return None
    segment = match.group(1)
    digits = re.match(r"^(\d+)", segment)
    return digits.group(1) if digits else segment


def page_matches_requested_url(actual_url: str, requested_url: str) -> bool:
    """Reject a stale page or a redirect to another Kuper entity."""

    requested = urlparse(requested_url)
    actual = urlparse(actual_url)
    actual_host = actual.netloc.lower().removeprefix("www.")
    requested_host = requested.netloc.lower().removeprefix("www.")
    if actual_host != requested_host:
        return False
    requested_product = _product_key(requested.path)
    if requested_product:
        return _product_key(actual.path) == requested_product
    return actual.path.rstrip("/") == requested.path.rstrip("/")


async def wait_for_page_ready(page: Page, timeout_sec: int, *, requested_url: str) -> None:
    """Ждёт карточку/листинг либо явную anti-bot страницу."""
    deadline_ms = max(1, timeout_sec) * 1000
    elapsed_ms = 0
    step_ms = 1_000
    while elapsed_ms <= deadline_ms:
        if await detect_antibot(page):
            return
        ready = False
        if page_matches_requested_url(page.url, requested_url):
            try:
                ready = await page.evaluate(
                    """() => Boolean(
                        document.querySelector("h1") ||
                        document.querySelector('a[href*="/product/"]') ||
                        document.querySelector('a[href*="/products/"]') ||
                        document.querySelector('script[type="application/ld+json"]')
                    )"""
                )
            except PlaywrightError:
                ready = False
        if ready:
            return
        await page.wait_for_timeout(step_ms)
        elapsed_ms += step_ms
    raise TimeoutError(
        f"Page did not become ready at requested URL in {timeout_sec}s: "
        f"requested={requested_url} actual={page.url}"
    )


async def resolve_antibot(
    page: Page,
    *,
    interactive_browser: bool,
    mode: str,
    wait_sec: float,
    max_checks: int,
) -> None:
    if not await detect_antibot(page):
        return
    if mode == "exit":
        raise AntiBotDetectedError("Kuper anti-bot page detected")

    effective_mode = "wait" if mode == "manual" and not interactive_browser else mode
    for attempt in range(1, max(1, max_checks) + 1):
        if effective_mode == "manual":
            print(
                f"Anti-bot {attempt}/{max_checks}: complete verification in the browser, then press Enter.",
                flush=True,
            )
            input()
            await page.wait_for_timeout(2_500)
        else:
            print(f"Anti-bot {attempt}/{max_checks}: waiting {wait_sec:.0f}s…", flush=True)
            await page.wait_for_timeout(int(max(1.0, wait_sec) * 1_000))
            try:
                await page.reload(wait_until="domcontentloaded", timeout=120_000)
            except PlaywrightTimeoutError:
                pass
            await page.wait_for_timeout(2_500)
        if not await detect_antibot(page):
            return
    raise AntiBotDetectedError("Kuper anti-bot page is still active after retries")


async def ensure_page_ready(
    page: Page,
    url: str,
    *,
    timeout_sec: int,
    interactive_browser: bool,
    antibot_mode: str,
    antibot_wait_sec: float,
    antibot_checks: int,
) -> None:
    print(f"Opening: {url}", flush=True)
    last_error: Exception | None = None
    for attempt in range(1, 4):
        try:
            await page.goto(url, wait_until="domcontentloaded", timeout=120_000)
        except PlaywrightTimeoutError as exc:
            # A navigation timeout is usable only if the browser actually reached
            # the requested entity. The readiness check below enforces that.
            last_error = exc
        except PlaywrightError as exc:
            if "net::ERR_ABORTED" in str(exc) or "Execution context was destroyed" in str(exc):
                last_error = exc
                await page.wait_for_timeout(1_000 * attempt)
                continue
            raise
        try:
            await wait_for_page_ready(page, timeout_sec, requested_url=url)
            await page.wait_for_timeout(1_200)
            await resolve_antibot(
                page,
                interactive_browser=interactive_browser,
                mode=antibot_mode,
                wait_sec=antibot_wait_sec,
                max_checks=antibot_checks,
            )
            # A manual/automatic anti-bot resolution can reload or redirect. Do
            # not continue until the requested entity is visible again.
            await wait_for_page_ready(page, timeout_sec, requested_url=url)
            return
        except (PlaywrightTimeoutError, TimeoutError) as exc:
            last_error = exc
            if attempt < 3:
                await page.wait_for_timeout(1_000 * attempt)
                continue
            break
    if last_error is not None:
        raise last_error
    raise RuntimeError(f"Could not open requested page: {url}")


async def read_category_meta(page: Page) -> dict[str, Any]:
    return await page.evaluate(
        r"""() => {
            const text = (node) => (node?.textContent || "").replace(/\s+/g, " ").trim() || null;
            return {
                h1: text(document.querySelector("h1")),
                breadcrumbs: Array.from(document.querySelectorAll('nav[aria-label*="breadcrumb"] a, [class*="breadcrumb"] a'))
                    .map(text)
                    .filter(Boolean),
                title: document.title || null,
                url: location.href,
            };
        }"""
    )


async def collect_product_cards(
    page: Page,
    *,
    base_url: str,
    max_products: int,
    max_scrolls: int,
    delay_sec: float,
    jitter_sec: float,
    stagnant_scrolls: int = 8,
) -> ListingResult:
    """Собирает карточки и сообщает, почему листинг остановился.

    ``max_products=0`` означает отсутствие потолка. Если Kuper не показал явный
    маркер конца списка, результат остаётся ``stalled`` — его нельзя честно
    объявлять полной категорией.
    """
    items_by_url: dict[str, dict[str, Any]] = {}
    same_count_rounds = 0
    previous_count = 0

    for scroll_idx in range(max(1, max_scrolls)):
        batch = await page.evaluate(
            """({ baseUrl }) => {
                const absolute = (href) => {
                    try {
                        const url = new URL(href, baseUrl);
                        // The redesigned storefront drops a product navigation
                        // back to the homepage unless the session id survives,
                        // so the query is preserved there and stripped elsewhere.
                        if (url.hostname !== "web.kuper.ru") url.search = "";
                        url.hash = "";
                        return url.toString();
                    } catch (_e) { return null; }
                };
                const clean = (value) => String(value || "").replace(/\\s+/g, " ").trim() || null;
                const rows = [];
                for (const anchor of document.querySelectorAll('a[href*="/product/"], a[href*="/products/"]')) {
                    if (anchor.getAttribute("href")?.startsWith("/products/") && anchor.closest('a[href*="/product/"]')) continue;
                    const productUrl = absolute(anchor.getAttribute("href") || "");
                    if (!productUrl) continue;
                    const card = anchor.closest("article, li, [data-testid*='product'], div") || anchor.parentElement || anchor;
                    const image = card?.querySelector("img");
                    const title = card?.querySelector("h2, h3, [data-testid*='title'], [class*='title']");
                    const prices = Array.from(card?.querySelectorAll('[class*="price"], [data-testid*="price"]') || [])
                        .map((node) => clean(node.textContent))
                        .filter(Boolean);
                    rows.push({
                        product_url: productUrl,
                        external_id: (productUrl.match(/\\/products?\\/([^/?#]+)/) || [null, null])[1],
                        name: clean(title?.textContent) || clean(anchor.textContent),
                        price_text: prices[0] || null,
                        old_price_text: prices[1] || null,
                        image: image?.currentSrc || image?.src || null,
                        card_text: clean(card?.innerText)?.slice(0, 600) || null,
                    });
                }
                const pageText = (document.body?.innerText || "").toLowerCase();
                const endOfList = [
                    "вы посмотрели все товары", "все товары загружены", "товары закончились", "это все товары"
                ].some((marker) => pageText.includes(marker));
                return { rows, endOfList };
            }""",
            {"baseUrl": base_url},
        )

        for item in batch.get("rows", []):
            product_url = item.get("product_url")
            if not product_url:
                continue
            parsed = urlparse(product_url)
            if parsed.netloc not in ALLOWED_KUPER_HOSTS or not PRODUCT_PATH_RE.match(parsed.path):
                continue
            items_by_url.setdefault(product_url, item)
            if max_products > 0 and len(items_by_url) >= max_products:
                return ListingResult(list(items_by_url.values()), "limit_reached", scroll_idx + 1)

        count = len(items_by_url)
        print(f"Scroll {scroll_idx + 1}/{max_scrolls}: collected {count} product URLs", flush=True)
        if batch.get("endOfList"):
            return ListingResult(list(items_by_url.values()), "end_of_list", scroll_idx + 1)
        if count == previous_count:
            same_count_rounds += 1
        else:
            same_count_rounds = 0
            previous_count = count
        if same_count_rounds >= max(1, stagnant_scrolls):
            return ListingResult(list(items_by_url.values()), "stalled", scroll_idx + 1)

        await page.mouse.wheel(0, 2_200)
        await human_delay(delay_sec, jitter_sec)

    return ListingResult(list(items_by_url.values()), "scroll_limit_reached", max(1, max_scrolls))


async def open_browser_context(
    playwright: Any,
    *,
    cdp_url: str | None,
    profile_dir: Path,
    headed: bool,
    browser_channel: str | None,
) -> tuple[BrowserContext, Browser | None, bool]:
    """Открывает внешний CDP браузер либо отдельный persistent profile вне репо.

    Возвращает ``(context, browser, owns_context)``. Внешний CDP браузер не
    закрывается скриптом.
    """
    if cdp_url:
        browser = await playwright.chromium.connect_over_cdp(cdp_url)
        context = browser.contexts[0] if browser.contexts else await browser.new_context()
        return context, browser, False

    profile_dir.mkdir(parents=True, exist_ok=True)
    options: dict[str, Any] = {"user_data_dir": str(profile_dir), "headless": not headed}
    if browser_channel:
        options["channel"] = browser_channel
    context = await playwright.chromium.launch_persistent_context(**options)
    return context, None, True
