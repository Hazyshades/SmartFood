"""Компактное извлечение полей карточки Kuper без __NEXT_DATA__ / сырого HTML."""

from __future__ import annotations

import re
from typing import Any

from playwright.async_api import Page


def _norm(s: str | None) -> str:
    if not s:
        return ""
    return re.sub(r"\s+", " ", str(s)).strip()


EXTRACT_KOROTKO_JS = r"""() => {
    const norm = (s) => {
        if (s == null) return "";
        return String(s).replace(/\s+/g, " ").trim();
    };

    const h1 = norm(document.querySelector("h1")?.textContent);

    const collectProducts = (node, out) => {
        if (!node || typeof node !== "object") return;
        const t = node["@type"];
        const types = Array.isArray(t) ? t : t ? [t] : [];
        if (types.includes("Product")) out.push(node);
        if (Array.isArray(node["@graph"])) for (const x of node["@graph"]) collectProducts(x, out);
    };

    let productLd = null;
    const productsFound = [];
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
        try {
            const j = JSON.parse(s.textContent || "{}");
            collectProducts(j, productsFound);
        } catch (_e) {}
    }
    if (productsFound.length) productLd = productsFound[0];

    const general_info = {};
    let composition = null;
    if (productLd && Array.isArray(productLd.additionalProperty)) {
        for (const p of productLd.additionalProperty) {
            const n = norm(p.name);
            let v = p.value;
            if (v && typeof v === "object") {
                if (v["@type"] === "Brand") v = v.name;
                else v = v.name || JSON.stringify(v);
            }
            v = norm(String(v ?? ""));
            if (!n) continue;
            if (/^состав$/i.test(n)) composition = v;
            else general_info[n] = v;
        }
    }

    const name = norm(productLd?.name) || h1 || null;
    let description = norm(productLd?.description) || null;

    const bodyText = document.body?.innerText || "";
    let price_line = null;
    const priceMatch = bodyText.match(/(\d[\d\s,\.]*\s*₽\s*за[^\n\r]{1,80})/);
    if (priceMatch) price_line = norm(priceMatch[1]);
    if (!price_line && productLd?.offers) {
        const of = Array.isArray(productLd.offers) ? productLd.offers[0] : productLd.offers;
        const pr = of?.price;
        const cur = of?.priceCurrency || "RUB";
        if (pr != null) {
            const ps = String(pr).replace(".", ",");
            price_line = cur === "RUB" ? `${ps} ₽` : `${ps} ${cur}`;
        }
    }

    let reviews_summary = null;
    const ar = productLd?.aggregateRating;
    if (ar && typeof ar === "object") {
        reviews_summary = {
            rating_value: ar.ratingValue != null ? Number(ar.ratingValue) : null,
            review_count: ar.reviewCount != null ? Number(ar.reviewCount) : null,
            best_rating: ar.bestRating != null ? Number(ar.bestRating) : null,
            worst_rating: ar.worstRating != null ? Number(ar.worstRating) : null,
        };
    }
    let reviews_caption = null;
    const cap = bodyText.match(/(\d+[,.]\d+[^\n\r]{0,6}[^\n\r]*?(?:оценк|отзыв)[^\n\r]{0,100})/i);
    if (cap) reviews_caption = norm(cap[1]);

    const reviews = [];
    const addReview = (r) => {
        if (!r || typeof r !== "object") return;
        let author = r.author;
        if (author && typeof author === "object") author = author.name;
        reviews.push({
            author: norm(author),
            date: norm(r.datePublished),
            text: norm(r.reviewBody || r.description),
            pros: norm(r.positiveNotes || r.pros),
            cons: norm(r.negativeNotes || r.cons),
            comment: norm(r.comment || r.headline),
        });
    };
    const rl = productLd?.review;
    if (Array.isArray(rl)) for (const r of rl) addReview(r);
    else if (rl) addReview(rl);

    let collections_line = null;
    const headings = Array.from(document.querySelectorAll("h2, h3"));
    for (const h of headings) {
        const ht = norm(h.textContent);
        if (/подбор/i.test(ht)) {
            const sec = h.closest("section") || h.parentElement;
            if (sec) {
                const t = norm(sec.innerText);
                if (t.length > 5) collections_line = t.slice(0, 4000);
            }
            break;
        }
    }

    if (!composition) {
        for (const h of headings) {
            if (/^состав$/i.test(norm(h.textContent))) {
                let el = h.nextElementSibling;
                for (let i = 0; i < 6 && el; i++) {
                    const tag = (el.tagName || "").toLowerCase();
                    if (/^h[1-6]$/.test(tag)) break;
                    const tx = norm(el.innerText);
                    if (tx.length > 1) {
                        composition = tx;
                        break;
                    }
                    el = el.nextElementSibling;
                }
                break;
            }
        }
    }

    if (!description) {
        for (const h of headings) {
            if (/описан/i.test(norm(h.textContent))) {
                let el = h.nextElementSibling;
                for (let i = 0; i < 8 && el; i++) {
                    const tag = (el.tagName || "").toLowerCase();
                    if (/^h[1-6]$/.test(tag)) break;
                    const tx = norm(el.innerText);
                    if (tx.length > 20) {
                        description = tx;
                        break;
                    }
                    el = el.nextElementSibling;
                }
                break;
            }
        }
    }

    const images = [];
    if (productLd?.image) {
        const im = productLd.image;
        const arr = Array.isArray(im) ? im : [im];
        for (const u of arr) {
            const s = typeof u === "string" ? u : u?.url;
            if (s && /^https?:\/\//i.test(s)) images.push(s);
        }
    }
    if (!images.length) {
        const og = document.querySelector('meta[property="og:image"]')?.getAttribute("content");
        if (og) images.push(og);
    }

    const categories = [];
    for (const a of document.querySelectorAll('nav[aria-label*="breadcrumb"] a, [class*="breadcrumb"] a')) {
        const t = norm(a.textContent);
        if (t && t !== "Главная") categories.push(t);
    }

    const stripStoreLabel = (s) => {
        if (!s) return null;
        const t = norm(s);
        if (!t) return null;
        const idx = t.indexOf(",");
        if (idx <= 0) return t;
        const tail = t.slice(idx + 1);
        const addrHints =
            /(\bул\.?\s|\bулиц|\bдом\s|№|\bпросп|\bпер\.|шоссе|\bш,|помещ|строен|\bМосква|\bСанкт|обл\.?|\bрайон|\d\s*кв|\d{3,}\b)/i;
        if (addrHints.test(tail)) return norm(t.slice(0, idx));
        return t;
    };

    const sellerNamesLd = [];
    if (productLd?.offers) {
        const ofs = Array.isArray(productLd.offers) ? productLd.offers : [productLd.offers];
        for (const ofn of ofs) {
            const sel = ofn?.seller;
            let nm = null;
            if (sel && typeof sel === "object") nm = sel.name;
            if (typeof nm === "string" && nm.trim()) {
                const cleaned = stripStoreLabel(norm(nm));
                if (cleaned && cleaned.length < 80) sellerNamesLd.push(cleaned);
            }
        }
    }

    const retailerNamesNd = [];
    try {
        const rawNd = document.querySelector("#__NEXT_DATA__")?.textContent;
        if (rawNd) {
            const nd = JSON.parse(rawNd);
            const queries = nd?.props?.pageProps?.reactQueryDehydratedState?.queries;
            const seen = new Set();
            const walk = (node, depth) => {
                if (depth > 18 || node == null || typeof node !== "object") return;
                if (Array.isArray(node)) {
                    for (const x of node) walk(x, depth + 1);
                    return;
                }
                const r = node.retailer;
                if (r && typeof r.name === "string") {
                    const n = stripStoreLabel(norm(r.name));
                    if (n && n.length > 0 && n.length < 80) {
                        const key = n.toLowerCase();
                        if (!seen.has(key)) {
                            seen.add(key);
                            retailerNamesNd.push(n);
                        }
                    }
                }
                for (const k of Object.keys(node)) walk(node[k], depth + 1);
            };
            if (Array.isArray(queries)) {
                for (const q of queries) walk(q?.state?.data, 0);
            }
            if (!retailerNamesNd.length) walk(nd, 0);
        }
    } catch (_e2) {}

    const store_names = [...new Set([...sellerNamesLd, ...retailerNamesNd])].slice(0, 12);
    let store_name = sellerNamesLd[0] || retailerNamesNd[0] || null;
    if (!store_name && store_names.length) store_name = store_names[0];

    return {
        name,
        price_line,
        composition,
        general_info,
        description,
        collections_line,
        reviews_summary,
        reviews_caption,
        reviews,
        images: images.slice(0, 8),
        categories: [...new Set(categories)],
        store_name,
        store_names,
    };
}"""


async def extract_korotko_compact(page: Page, product_url: str) -> dict[str, Any]:
    """Снимок страницы товара: только нужные пользователю поля (без next_data)."""
    data = await page.evaluate(EXTRACT_KOROTKO_JS)
    if not isinstance(data, dict):
        data = {}
    ext = _extract_external_id(product_url)
    return {
        "product_url": product_url,
        "external_id": ext,
        "name": data.get("name"),
        "price_line": data.get("price_line"),
        "composition": data.get("composition"),
        "general_info": data.get("general_info") if isinstance(data.get("general_info"), dict) else {},
        "description": data.get("description"),
        "collections_line": data.get("collections_line"),
        "reviews_summary": data.get("reviews_summary"),
        "reviews_caption": data.get("reviews_caption"),
        "reviews": data.get("reviews") if isinstance(data.get("reviews"), list) else [],
        "images": data.get("images") if isinstance(data.get("images"), list) else [],
        "categories": data.get("categories") if isinstance(data.get("categories"), list) else [],
        "store_name": data.get("store_name"),
        "store_names": data.get("store_names") if isinstance(data.get("store_names"), list) else [],
    }


def _extract_external_id(url: str) -> str | None:
    m = re.search(r"/products/(\d+)", url)
    return m.group(1) if m else None
