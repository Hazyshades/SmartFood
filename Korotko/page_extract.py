"""Извлечение полезных полей страницы товара Kuper без сохранения HTML/Next data."""

from __future__ import annotations

import re
from typing import Any

from playwright.async_api import Page

from Korotko.nutrition import NUTRITION_FIELDS, extract_nutrition


PRODUCT_RECORD_VERSION = "2.1"


def _normalise_text(value: object) -> str | None:
    text = re.sub(r"\s+", " ", str(value or "")).strip()
    return text or None


def _extract_external_id(url: str) -> str | None:
    """Product id for either Kuper surface.

    The original site exposes `/products/<id>`; the redesigned storefront at
    web.kuper.ru uses `/product/<slug>-<hash>`, so the slug itself is the
    stable identifier there.
    """
    legacy = re.search(r"/products/(\d+)", url)
    if legacy:
        return legacy.group(1)
    redesigned = re.search(r"/product/([^/?#]+)", url)
    if not redesigned:
        return None
    return re.split(r"-\d{6,}$", redesigned.group(1))[0] or None


def _nutrition_status(nutrition: dict[str, Any]) -> str:
    if nutrition.get("confidence") == "conflict":
        return "conflict"
    count = sum(nutrition.get(field) is not None for field in NUTRITION_FIELDS)
    if count == len(NUTRITION_FIELDS) and nutrition.get("confidence") == "confirmed":
        return "complete"
    if count:
        return "partial"
    return "missing"


EXTRACT_KOROTKO_JS = r"""() => {
    const norm = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
    const lower = (value) => norm(value).toLocaleLowerCase("ru-RU");
    const h1 = norm(document.querySelector("h1")?.textContent);

    const productNodes = [];
    const collectProducts = (node) => {
        if (Array.isArray(node)) {
            node.forEach(collectProducts);
            return;
        }
        if (!node || typeof node !== "object") return;
        const type = node["@type"];
        const types = Array.isArray(type) ? type : type ? [type] : [];
        if (types.includes("Product")) productNodes.push(node);
        if (Array.isArray(node["@graph"])) node["@graph"].forEach(collectProducts);
    };
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
        try { collectProducts(JSON.parse(script.textContent || "{}")); } catch (_error) {}
    }
    const pageId = location.pathname.match(/^\/products\/(\d+)(?:-|$)/)?.[1];
    const productLd = productNodes.find((product) => pageId && norm(product?.sku) === pageId)
        || productNodes.find((product) => norm(product?.name) === h1)
        || productNodes[0]
        || null;

    // Nutrition must belong to this product, not just occur somewhere on its page.
    const NUTRITION_ROOT = '[class*="NutritionFacts_root"],[class*="nutrition-facts__root"],[data-nutrition]';
    const PRODUCT_SCOPE = '[data-product-id],[data-sku],[data-product-url],[itemscope][itemtype$="Product"],a[href*="/products/"],a[href*="/product/"]';
    const RECOMMENDATIONS = 'aside,[data-recommendations],[class*="recommend" i],[class*="similar" i],[class*="carousel" i]';
    const nutritionLabel = /бел|жир|углев|калор|энергет|пищевая|питательная|кбжу/i;
    const urlPath = (value) => {
        try {
            const url = new URL(value, location.href);
            return `${url.origin}${url.pathname.replace(/\/$/, "")}`;
        } catch (_error) {
            return null;
        }
    };
    const pagePath = urlPath(location.href);
    const pageSlug = location.pathname.match(/^\/product\/([^/]+)/)?.[1]?.replace(/-\d{6,}$/, "");
    const identityProducts = productNodes.filter(product =>
        (pageId && norm(product.sku) === pageId) || (product.url && urlPath(product.url) === pagePath));
    const knownIds = new Set([pageId, pageSlug, ...identityProducts.map(product => norm(product.sku))].filter(Boolean));
    const scopeIdentity = (scope) => {
        const id = norm(scope.dataset.productId || scope.dataset.sku);
        const url = scope.dataset.productUrl || scope.getAttribute("itemid") || (scope.matches("a") ? scope.href : "");
        if ((id && !knownIds.has(id)) || (url && urlPath(url) !== pagePath)) return -1;
        return id || url ? 1 : 0;
    };
    const headings = [...document.querySelectorAll("h1")].filter(heading => {
        if (!norm(heading.textContent) || heading.closest(RECOMMENDATIONS)) return false;
        for (let node = heading; node; node = node.parentElement) {
            if (node.matches(PRODUCT_SCOPE) && scopeIdentity(node) < 0) return false;
        }
        return true;
    });
    const productHeading = headings.length === 1 ? headings[0] : null;
    const nutritionOwner = productHeading?.closest(PRODUCT_SCOPE)
        || productHeading?.closest('main,[role="main"]')
        || productHeading?.closest('[class*="ProductPage_"],[class*="product-page__"],[class*="ProductDetails_"],[class*="product-details__"],[class*="product-detail__"],[class*="content"],[class*="rightSide"]')
        || null;
    const ownsNutrition = (node) => {
        if (!nutritionOwner?.contains(node)) return false;
        for (let parent = node; parent; parent = parent.parentElement) {
            if (parent.matches(RECOMMENDATIONS)) return false;
            if (parent.matches(PRODUCT_SCOPE)) {
                if (scopeIdentity(parent) < 0) return false;
                if (parent !== nutritionOwner && !parent.contains(productHeading) && scopeIdentity(parent) !== 1) return false;
                const name = norm(parent.dataset.productName);
                if (name && name !== norm(productHeading.textContent)) return false;
            }
            if (parent === nutritionOwner) return true;
        }
        return false;
    };
    const nutritionRoots = nutritionOwner ? [...nutritionOwner.querySelectorAll(NUTRITION_ROOT)].filter(ownsNutrition) : [];
    // Ordinary tables/definition lists are also independent nutrition blocks.
    // Do not turn a table nested in a storefront block into a second candidate.
    for (const table of nutritionOwner?.querySelectorAll("table,dl") || []) {
        if (!ownsNutrition(table) || table.closest(NUTRITION_ROOT)) continue;
        if ([...table.querySelectorAll("dt,th,td:first-child")].some(node => nutritionLabel.test(norm(node.textContent)))) {
            nutritionRoots.push(table);
        }
    }
    const rootFor = (node) => {
        for (let parent = node; parent && parent !== nutritionOwner.parentElement; parent = parent.parentElement) {
            if (nutritionRoots.includes(parent)) return parent;
        }
        return null;
    };
    const basis100 = /(?:на\s*)?100\s*(?:гр\.?|г|g)(?![\p{L}\d])/iu;
    const portionBasis = /порци/iu;
    const blockBasis = (root) => {
        const titles = [...root.querySelectorAll(
            'h2,h3,h4,caption,dt,th,td:first-child,[class*="NutritionFacts_title"],[class*="nutrition-facts__title"],[data-nutrition-basis]'
        )].filter(node => ownsNutrition(node) && rootFor(node) === root).map(node => norm(node.textContent));
        const per100 = titles.filter(text => basis100.test(text));
        const portion = titles.some(text => portionBasis.test(text));
        const otherBasis = titles.some(text => /(?:на|за)\s*\d/iu.test(text) && !basis100.test(text));
        if (portion && !per100.length && !otherBasis) return "portion";
        if (!per100.length || portion || otherBasis) return "unknown";
        return "100g";
    };
    const nutritionBlocks = nutritionRoots.map(root => ({root, basis: blockBasis(root)}))
        .filter(block => block.basis !== "portion");
    const selectedNutritionRoot = nutritionBlocks.length === 1 && nutritionBlocks[0].basis === "100g"
        ? nutritionBlocks[0].root : null;

    const generalInfo = {};
    const setInfo = (label, value) => {
        const key = norm(label);
        const text = norm(value);
        if (key && text && !(key in generalInfo)) generalInfo[key] = text;
    };
    let composition = null;
    let compositionSource = null;

    const readProperties = (properties) => {
        const rows = Array.isArray(properties) ? properties : properties ? [properties] : [];
        for (const property of rows) {
            const label = norm(property?.name);
            let value = property?.value;
            if (value && typeof value === "object") value = value.name || value.value || JSON.stringify(value);
            const text = norm(value);
            if (!label || !text) continue;
            if (lower(label) === "состав" && !composition) {
                composition = text;
                compositionSource = "ld_json.additionalProperty.Состав";
            } else {
                setInfo(label, text);
            }
        }
    };
    readProperties(productLd?.additionalProperty);

    const readRow = (label, value) => {
        if (!nutritionLabel.test(norm(label?.textContent))
            || (ownsNutrition(label) && ownsNutrition(value) && selectedNutritionRoot
                && rootFor(label) === selectedNutritionRoot && rootFor(value) === selectedNutritionRoot
                && !portionBasis.test(norm(label.textContent) + " " + norm(value?.textContent)))) {
            setInfo(label?.textContent, value?.textContent);
        }
    };
    for (const list of document.querySelectorAll("dl")) {
        const labels = list.querySelectorAll("dt");
        for (const label of labels) readRow(label, label.nextElementSibling);
    }
    for (const row of document.querySelectorAll("tr")) {
        const cells = row.querySelectorAll("th, td");
        if (cells.length >= 2) readRow(cells[0], cells[1]);
    }

    const headingBlock = (pattern, maxLength = 3500) => {
        for (const heading of document.querySelectorAll("h2, h3, h4")) {
            if (!pattern.test(norm(heading.textContent))) continue;
            const parts = [];
            let node = heading.nextElementSibling;
            for (let i = 0; i < 10 && node; i += 1, node = node.nextElementSibling) {
                if (/^h[1-6]$/i.test(node.tagName || "")) break;
                const text = norm(node.innerText || node.textContent);
                if (text) parts.push(text);
                if (parts.join(" ").length >= maxLength) break;
            }
            const text = norm(parts.join(" "));
            if (text) return text.slice(0, maxLength);
        }
        return null;
    };

    if (!composition) {
        const fromHeading = headingBlock(/^состав$/i, 7000);
        if (fromHeading) {
            composition = fromHeading;
            compositionSource = "page_heading.Состав";
        }
    }

    const description = norm(productLd?.description) || headingBlock(/описани/i, 4000) || null;
    // Collapsed blocks still carry textContent. Read each row only once and
    // only inside the selected root; headings from another block prove nothing.
    const NUTRITION_ROW = '[class*="property"]:not([class*="propertyCell"]):not([class*="propertyName"]):not([class*="propertyValue"]):not([class*="propertyList"]):not([class*="propertyRoot"]):not([class*="propertyTitle"])';
    const nutritionNames = selectedNutritionRoot?.querySelectorAll(
        '[class*="NutritionFacts_propertyName"],[class*="nutrition-facts__propertyName"]'
    ) || [];
    const nutritionRows = [...new Set([...nutritionNames].map(node => node.closest(NUTRITION_ROW)))]
        .filter(row => row && ownsNutrition(row) && rootFor(row) === selectedNutritionRoot);
    const nutritionFacts = nutritionRows.map(row => {
        const label = norm(row.querySelector('[class*="propertyName"]')?.textContent);
        if (!label || portionBasis.test(norm(row.textContent))) return null;
        const dedicated = norm(row.querySelector('[class*="propertyValue"]')?.textContent);
        const cell = norm(row.querySelector('[class*="propertyCell"]')?.textContent);
        const leading = cell.match(/^(\d+(?:[.,]\d+)?)/);
        const value = dedicated || leading?.[1];
        if (!value) return null;
        // The redesigned cell is "0.8Белки". Its known field and this root's
        // own per-100g title supply the omitted unit, including for real zeros.
        const unit = dedicated ? "" : (/калор|ккал|энергет/i.test(label) ? " ккал" : " г");
        return `${label}: ${value}${unit}`;
    }).filter(Boolean);
    let nutritionText = null;
    if (selectedNutritionRoot) {
        const facts = nutritionFacts.length ? nutritionFacts : [...selectedNutritionRoot.querySelectorAll("dt,tr")]
            .filter(row => ownsNutrition(row) && rootFor(row) === selectedNutritionRoot)
            .map(row => row.matches("dt")
                ? `${norm(row.textContent)}: ${ownsNutrition(row.nextElementSibling) ? norm(row.nextElementSibling.textContent) : ""}`
                : [...row.querySelectorAll("th,td")].map(cell => norm(cell.textContent)).join(": "))
            .filter(text => !portionBasis.test(text));
        if (facts.length) nutritionText = ["Пищевая ценность на 100 г", ...facts].join(". ").slice(0, 4000);
    }

    const images = [];
    const addImage = (value) => {
        const url = typeof value === "string" ? value : value?.url;
        if (url && /^https?:\/\//i.test(url) && !images.includes(url)) images.push(url);
    };
    const ldImages = productLd?.image;
    (Array.isArray(ldImages) ? ldImages : [ldImages]).forEach(addImage);
    if (!images.length) addImage(document.querySelector('meta[property="og:image"]')?.getAttribute("content"));

    const offer = Array.isArray(productLd?.offers) ? productLd.offers[0] : productLd?.offers;
    let priceLine = null;
    if (offer?.price != null) {
        const price = String(offer.price).replace(".", ",");
        priceLine = offer.priceCurrency === "RUB" || !offer.priceCurrency ? `${price} ₽` : `${price} ${offer.priceCurrency}`;
    }
    if (!priceLine) {
        // The redesigned storefront renders the same price components for
        // delivery, per-unit rates and the "similar products" carousel, and on
        // a page without a selected store the product panel has no price at
        // all. A price is only recorded when it is inside the product panel,
        // otherwise the row stays empty rather than carrying another
        // product's number.
        const titleNode = Array.from(document.querySelectorAll("h1"))
            .find((node) => (node.textContent || "").trim());
        const panel = titleNode?.closest('[class*="rightSide"], [class*="content"]') || null;
        const scope = panel || document;
        const current = scope.querySelector('[class*="price__price"]');
        if (current) {
            priceLine = norm(current.textContent);
        }
    }

    const categories = Array.from(document.querySelectorAll('nav[aria-label*="breadcrumb"] a, [class*="breadcrumb"] a'))
        .map((node) => norm(node.textContent))
        .filter(Boolean);
    const seller = offer?.seller;
    const storeName = norm(typeof seller === "object" ? seller?.name : seller) || null;
    const productUrl = norm(productLd?.url) || null;

    return {
        observed_page_url: location.href,
        observed_ld_product_url: productUrl,
        name: norm(productLd?.name) || h1 || null,
        price_line: priceLine,
        composition,
        composition_source: compositionSource,
        general_info: generalInfo,
        description,
        nutrition_text: nutritionText,
        images: images.slice(0, 8),
        categories: [...new Set(categories)],
        store_name: storeName,
        store_names: storeName ? [storeName] : [],
    };
}"""


def compact_product_from_page_data(data: dict[str, Any], product_url: str) -> dict[str, Any]:
    """Преобразует результат browser.evaluate в версионированную запись товара.

    Функция не зависит от Playwright и покрыта unit-тестами.
    """
    raw = data if isinstance(data, dict) else {}
    general_info = raw.get("general_info") if isinstance(raw.get("general_info"), dict) else {}
    composition = _normalise_text(raw.get("composition"))
    nutrition_text = raw.get("nutrition_text")
    nutrition_text = nutrition_text[:4000] if isinstance(nutrition_text, str) and nutrition_text.strip() else None
    nutrition = extract_nutrition(
        general_info,
        _normalise_text(raw.get("description")),
        nutrition_text,
    )
    return {
        "product_url": product_url,
        "external_id": _extract_external_id(product_url),
        "observed_page_url": _normalise_text(raw.get("observed_page_url")),
        "observed_ld_product_url": _normalise_text(raw.get("observed_ld_product_url")),
        "name": _normalise_text(raw.get("name")),
        "price_line": _normalise_text(raw.get("price_line")),
        "composition": composition,
        "composition_source": _normalise_text(raw.get("composition_source")),
        "general_info": general_info,
        "description": _normalise_text(raw.get("description")),
        "nutrition": nutrition,
        "quality": {
            "composition": "present" if composition else "missing",
            "nutrition": _nutrition_status(nutrition),
        },
        "images": raw.get("images") if isinstance(raw.get("images"), list) else [],
        "categories": raw.get("categories") if isinstance(raw.get("categories"), list) else [],
        "store_name": _normalise_text(raw.get("store_name")),
        "store_names": raw.get("store_names") if isinstance(raw.get("store_names"), list) else [],
    }


async def extract_korotko_compact(page: Page, product_url: str) -> dict[str, Any]:
    data = await page.evaluate(EXTRACT_KOROTKO_JS)
    raw = data if isinstance(data, dict) else {}
    expected_id = _extract_external_id(product_url)
    observed_id = _extract_external_id(str(raw.get("observed_page_url") or ""))
    ld_id = _extract_external_id(str(raw.get("observed_ld_product_url") or ""))
    if expected_id and observed_id != expected_id:
        raise RuntimeError(
            f"Product page identity mismatch: requested={expected_id} observed={observed_id or 'missing'}"
        )
    if expected_id and ld_id and ld_id != expected_id:
        raise RuntimeError(f"Product JSON-LD identity mismatch: requested={expected_id} ld={ld_id}")
    product = compact_product_from_page_data(raw, product_url)
    product["extractor_version"] = PRODUCT_RECORD_VERSION
    return product


# Backward-compatible import for callers that used the old private helper.
_extract_nutrition = extract_nutrition
