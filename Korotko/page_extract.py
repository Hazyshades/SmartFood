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
    const productLd = productNodes.find((product) => norm(product?.name) === h1) || productNodes[0] || null;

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

    for (const list of document.querySelectorAll("dl")) {
        const labels = list.querySelectorAll("dt");
        for (const label of labels) setInfo(label.textContent, label.nextElementSibling?.textContent);
    }
    for (const row of document.querySelectorAll("tr")) {
        const cells = row.querySelectorAll("th, td");
        if (cells.length >= 2) setInfo(cells[0]?.textContent, cells[1]?.textContent);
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
    // Nutrition is rendered as one row per property, but the two storefronts
    // disagree on markup: kuper.ru uses li.NutritionFacts_propertyName__* with
    // the "на 100 г" heading, web.kuper.ru uses nutrition-facts__propertyName-*
    // with a bare "На 100 г" title. Both are found by anchoring on the label
    // node and walking up to its row, which avoids matching the nested cell
    // and value nodes that share the same class prefix. The block is collapsed
    // on a fresh load, so textContent is used — innerText is empty while hidden.
    // The row must be matched explicitly: a bare `[class*="property"]` closest()
    // lands on propertyCell, which wraps both the number and the label.
    const NUTRITION_ROW = '[class*="property"]:not([class*="propertyCell"]):not([class*="propertyName"]):not([class*="propertyValue"]):not([class*="propertyList"]):not([class*="propertyRoot"]):not([class*="propertyTitle"])';
    const nutritionRows = Array.from(document.querySelectorAll('[class*="propertyName"]'))
        .map((nameNode) => nameNode.closest(NUTRITION_ROW))
        .filter(Boolean);
    const nutritionFacts = nutritionRows
        .map((row) => {
            const label = norm(row.querySelector('[class*="propertyName"]')?.textContent);
            if (!label) {
                return null;
            }
            const dedicated = norm(row.querySelector('[class*="propertyValue"]')?.textContent);
            const cell = norm(row.querySelector('[class*="propertyCell"]')?.textContent) || "";
            // On web.kuper.ru the cell holds "0.8Белки" — number, then the label
            // again, and no unit at all. Take the leading number and restore the
            // unit the parser requires, since the block title fixes the basis
            // and these four fields are grams and kilocalories.
            const leading = cell.match(/^([\d]+(?:[.,]\d+)?)/);
            const value = dedicated || (leading ? leading[1] : null);
            if (!value) {
                return null;
            }
            const unit = dedicated ? "" : (/калор|ккал/i.test(label) ? " ккал" : " г");
            return `${label}: ${value}${unit}`;
        })
        .filter(Boolean);

    // The basis is a heading on one surface and a bare title on the other, and
    // _parse_text_block discards a basis-less block outright, so it is rebuilt
    // as a clean label rather than copied from the container text.
    // The basis is a heading on one surface and a bare title on the other, and
    // it only renders reliably inside the block root, so the whole block is
    // scanned rather than one class that may or may not be present.
    const nutritionBlockText = norm(
        document.querySelector('[class*="nutrition-facts__root"], [class*="NutritionFacts_root"]')?.textContent
        || document.querySelector('[class*="nutrition-facts__title"], [class*="NutritionFacts_title"]')?.textContent
    );
    const basisPhrase = [...document.querySelectorAll("h1, h2, h3, h4, div, span")]
        .map((n) => n.textContent || "")
        .find((text) => /пищевая\s+ценность\s+на\s+100\s*г/i.test(text) && text.length < 4000);
    const basisMatch = (nutritionBlockText || "").match(/на\s*100\s*(?:г|гр)\b/i);
    const nutritionHeading = /пищевая\s+ценность\s+на\s+100\s*г/i.test(basisPhrase || "")
        ? "Пищевая ценность на 100 г"
        : basisMatch
            ? `Пищевая ценность ${basisMatch[0]}`
            : norm(headingBlock(/(?:пищевая|питательная|энергетическая)\s+ценность|кбжу/i, 120));
    const nutritionText = nutritionFacts.length
        ? [nutritionHeading, ...nutritionFacts].filter(Boolean).join(". ")
        : norm(headingBlock(/(?:пищевая|питательная|энергетическая)\s+ценность|кбжу|белки.*жиры/i, 4000));
    const nutritionPairs = Object.entries(generalInfo)
        .filter(([label]) => /бел|жир|углев|калор|энергет|пищевая|питательная|кбжу/i.test(label))
        .map(([label, value]) => `${label}: ${value}`)
        .join("; ");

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
        nutrition_text: [nutritionText ? "Пищевая ценность " + nutritionText : null, nutritionPairs].filter(Boolean).join("\n") || null,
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
    nutrition_text = _normalise_text(raw.get("nutrition_text"))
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
