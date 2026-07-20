from __future__ import annotations

import asyncio
import unittest

from playwright.async_api import TimeoutError as PlaywrightTimeoutError

from Korotko.browser import ensure_page_ready, page_matches_requested_url
from Korotko.page_extract import extract_korotko_compact


class _StalePage:
    url = "https://kuper.ru/products/111-old"

    async def goto(self, _url: str, **_kwargs: object) -> None:
        raise PlaywrightTimeoutError("navigation timed out")

    async def evaluate(self, script: str, *_args: object) -> bool:
        # The stale page has normal-looking content but it is the wrong product.
        return False if "document.title" in script else True

    async def wait_for_timeout(self, _milliseconds: int) -> None:
        return None


class _IdentityMismatchPage:
    async def evaluate(self, _script: str) -> dict[str, object]:
        return {
            "observed_page_url": "https://kuper.ru/products/111-old",
            "observed_ld_product_url": "https://kuper.ru/products/111-old",
        }


class BrowserIdentityTests(unittest.TestCase):
    def test_url_match_requires_the_same_product_id(self) -> None:
        self.assertTrue(
            page_matches_requested_url(
                "https://kuper.ru/products/222-new-slug?store=1",
                "https://kuper.ru/products/222-old-slug",
            )
        )
        self.assertFalse(
            page_matches_requested_url(
                "https://kuper.ru/products/111-old",
                "https://kuper.ru/products/222-new",
            )
        )

    def test_navigation_timeout_cannot_accept_a_stale_product_page(self) -> None:
        with self.assertRaises(TimeoutError):
            asyncio.run(
                ensure_page_ready(
                    _StalePage(),  # type: ignore[arg-type]
                    "https://kuper.ru/products/222-new",
                    timeout_sec=1,
                    interactive_browser=False,
                    antibot_mode="exit",
                    antibot_wait_sec=0,
                    antibot_checks=1,
                )
            )

    def test_extractor_rejects_page_identity_mismatch(self) -> None:
        with self.assertRaisesRegex(RuntimeError, "identity mismatch"):
            asyncio.run(
                extract_korotko_compact(  # type: ignore[arg-type]
                    _IdentityMismatchPage(),
                    "https://kuper.ru/products/222-new",
                )
            )


if __name__ == "__main__":
    unittest.main()
