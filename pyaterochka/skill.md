# Analytics Platform Parsers — Pyaterochka (5ka.ru) Edition

## When to Use This Skill

Activate this skill when the user wants to:
- Collect or scrape product catalog data from **Пятёрочка (5ka.ru)**
- Build an automated price monitoring or inventory tracking system
- Parse product information: prices, discounts, PLU codes, categories, images
- Understand how to use the `pyaterochka-api` Python library
- Get store-specific data using geolocation or SAP store codes

---

## What You Need From the User Before Starting

| Requirement | How to get it | Notes |
|-------------|---------------|-------|
| Python 3.9+ | `python --version` | Required for async support |
| `pyaterochka-api` package | `pip install pyaterochka-api` | Latest version from PyPI [[1]] |
| `camoufox` for browser fingerprinting | `python -m camoufox fetch` | Required to mimic real user behavior [[18]] |
| Optional: `Pillow` for image handling | `pip install Pillow` | Only if downloading product images |
| Target region/address | User input | For geolocation-based store selection |
| Specific SAP store code (optional) | From `delivery_panel_store()` or user input | Needed for store-specific catalog access |

---

## Pyaterochka API: Key Facts (Read First)

- **Auth**: No authentication required — library mimics anonymous user session
- **API Type**: Undocumented internal endpoints, accessed via reverse-engineered client [[19]]
- **Async-only**: All methods are `async` — use `asyncio.run()` or async context
- **Browser emulation**: Uses `camoufox` to avoid bot detection — run `python -m camoufox fetch` before first use [[18]]
- **Store-specific data**: Most catalog endpoints require `sap_code_store_id` — get it via `delivery_panel_store()` or geolocation
- **Date format**: Not applicable for catalog data; timestamps in responses are Unix milliseconds
- **Rate limits**: Library includes built-in delays; avoid making >10 requests/second manually

---

## Step-by-Step: Implement Pyaterochka Parser

### Step 0: Setup and Initialization

```python
from pyaterochka_api import PyaterochkaAPI
import asyncio

async def main():
    async with PyaterochkaAPI() as api:
        # Your parsing logic here
        pass

if __name__ == "__main__":
    asyncio.run(main())
```

> ⚠️ **Before first run**: Execute `python -m camoufox fetch` to download browser fingerprints [[1]]

### Step 1: Get Store Context (SAP Code)

Most catalog methods require a store identifier. Two ways to get it:

**Option A: Get current delivery store**
```python
store_info = await api.delivery_panel_store()
sap_code = store_info["selectedStore"]["sapCode"]
```

**Option B: Use geolocation to find stores**
```python
# Search for addresses
suggest = await api.Geolocation.suggest("москва, тверская")
address_data = suggest.json()["results"][0]

# Get geocoordinates
geo = await api.Geolocation.geocode()
pos = geo.json()["response"]["GeoObjectCollection"]["featureMember"][0]["GeoObject"]["Point"]["pos"]
longitude, latitude = pos.split()
```

### Step 2: Fetch Category Tree

```python
tree_resp = await api.Catalog.tree(sap_code_store_id=sap_code)
categories = tree_resp.json()

# Example structure:
# [
#   {
#     "id": "cat_123",
#     "name": "Молочная продукция",
#     "categories": [...],  # subcategories
#     "image_link": "https://..."
#   }
# ]
```

### Step 3: Fetch Products in a Category

```python
products_resp = await api.Catalog.products_list(
    category_id="cat_123",
    sap_code_store_id=sap_code,
    page=1,           # optional, default 1
    page_size=50      # optional, max ~100
)
products_data = products_resp.json()

# Key fields in each product:
# - plu: unique product identifier (required for details)
# - name: product name
# - price: current price (in rubles, as float)
# - discount: discount info if applicable
# - image: product image URL
# - availability: stock status for this store
```

### Step 4: Get Detailed Product Info

```python
product_resp = await api.Catalog.Product.info(
    sap_code_store_id=sap_code,
    plu_id="12345678"  # PLU from products_list
)
product = product_resp.json()

# Extended fields:
# - full_description
# - composition, nutritional_info
# - all images (gallery)
# - promotions, loyalty points
# - similar products
```

### Step 5: Download Product Images (Optional)

```python
from PIL import Image

image_url = product["images"][0]["url"]
image_stream = await api.General.download_image(image_url)

with Image.open(image_stream) as img:
    img.save(f"product_{product['plu']}.png")
```

---

## Advanced: Bulk Data Collection Patterns

### Fetch All Products from All Categories

```python
async def scrape_full_catalog(api, sap_code):
    catalog = await api.Catalog.tree(sap_code_store_id=sap_code)
    
    async def traverse_categories(cat_list):
        for cat in cat_list:
            # Get products in this category
            products = await api.Catalog.products_list(
                category_id=cat["id"], 
                sap_code_store_id=sap_code
            )
            yield from products.json()["products"]
            
            # Recurse into subcategories
            if cat.get("categories"):
                async for sub_prod in traverse_categories(cat["categories"]):
                    yield sub_prod
    
    async for product in traverse_categories(catalog):
        # Process or store product data
        print(f"{product['plu']}: {product['name']} — {product['price']} ₽")
        await asyncio.sleep(0.1)  # Rate limiting
```

### Monitor Price Changes Over Time

```python
import json
from datetime import datetime

async def monitor_prices(api, sap_code, target_plus, interval_minutes=60):
    while True:
        timestamp = datetime.now().isoformat()
        for plu in target_plus:
            info = await api.Catalog.Product.info(
                sap_code_store_id=sap_code, 
                plu_id=plu
            )
            data = info.json()
            record = {
                "timestamp": timestamp,
                "plu": plu,
                "name": data["name"],
                "price": data["price"],
                "discount": data.get("discount"),
                "availability": data.get("availability")
            }
            # Save to file/database
            with open(f"price_log_{plu}.jsonl", "a") as f:
                f.write(json.dumps(record) + "\n")
        await asyncio.sleep(interval_minutes * 60)
```

---

## Critical Rules — DO and DON'T

### DO:
- **DO** run `python -m camoufox fetch` before first use — required for browser fingerprinting [[18]]
- **DO** use `async with PyaterochkaAPI()` context manager — ensures proper session cleanup
- **DO** get `sap_code_store_id` before calling catalog methods — most endpoints require it
- **DO** add `asyncio.sleep(0.1-0.5)` between requests when scraping bulk data
- **DO** handle HTTP errors with try/except — network requests can fail
- **DO** parse numeric fields (`price`, `discount_value`) as floats, not strings
- **DO** use PLU codes as primary product identifiers — they are stable across sessions

### DON'T:
- **DON'T** skip the `camoufox fetch` step — requests may be blocked as bots [[19]]
- **DON'T** call catalog methods without `sap_code_store_id` — you'll get generic/empty data
- **DON'T** assume `availability: true` means in-stock — check `stock_level` field if present
- **DON'T** make >20 requests/second — may trigger rate limiting on 5ka.ru
- **DON'T** use `plu` as integer — always treat as string (leading zeros matter)
- **DON'T** cache category trees for >24 hours — catalog structure changes frequently
- **DON'T** ignore `region_id` in responses — prices and availability are region-specific

---

## Error Recovery Playbook

### `pyaterochka_api.exceptions.BrowserFingerprintError`
→ Camoufox fingerprints not loaded. Run: `python -m camoufox fetch` and retry [[18]]

### HTTP 403/429 on catalog requests
→ Rate limited. Add `asyncio.sleep(1-2)` before retry. Reduce concurrent requests.

### Empty products list for valid category
→ Store may not have items in this category. Try different `sap_code_store_id` or check `availability` filters.

### `KeyError: 'sapCode'` in `delivery_panel_store()`
→ Geolocation failed. Provide explicit coordinates or address via `Geolocation.suggest()` first.

### Product details return 404 for known PLU
→ Product may be discontinued or region-locked. Log and skip; don't retry immediately.

### Images fail to download
→ CDN links may expire. Re-fetch product info to get fresh `image_link`, then retry `download_image()`.

---

## Quick Reference: All Methods

| Module | Method | Purpose | Required Params |
|--------|--------|---------|----------------|
| **Core** | `PyaterochkaAPI()` | Initialize async client | None |
| **Core** | `delivery_panel_store()` | Get current store context | None |
| **Catalog** | `tree(sap_code_store_id)` | Fetch full category tree | `sap_code_store_id` |
| **Catalog** | `products_list(category_id, sap_code_store_id)` | List products in category | `category_id`, `sap_code_store_id` |
| **Catalog.Product** | `info(plu_id, sap_code_store_id)` | Get detailed product info | `plu_id`, `sap_code_store_id` |
| **Geolocation** | `suggest(query)` | Search addresses by text | `query: str` |
| **Geolocation** | `geocode()` | Get current coordinates | None (uses IP) |
| **General** | `download_image(url)` | Download image as stream | `url: str` |

---

## Data Schema Highlights   

### Product Object (from `products_list`)
```json
{
  "plu": "12345678",           // string, unique ID
  "name": "Молоко 3.2% 1л",
  "price": 89.99,              // float, rubles
  "old_price": 109.99,         // optional, for discounts
  "discount": {"type": "sale", "value": 18}, // optional
  "image": "https://cdn.5ka.ru/...",
  "availability": true,        // boolean
  "unit": "шт",                // unit of measure
  "weight": "1000 г",          // display weight/volume
  "rating": 4.7,               // optional, float
  "review_count": 142          // optional, int
}
```

### Category Object (from `tree`)
```json
{
  "id": "cat_dairy",
  "name": "Молочная продукция",
  "slug": "molochnaya-produkciya",
  "image_link": "https://...",
  "categories": [...],         // nested subcategories
  "product_count": 245         // approximate
}
```

---

## Installation & Dependencies

```bash
# Core package
pip install pyaterochka-api

# Required: browser fingerprinting
python -m camoufox fetch

# Optional: for image processing
pip install Pillow

# Optional: for data export
pip install pandas openpyxl
```

> 📦 Package info: Latest version 0.2.2 (Nov 2025), async-only, Python 3.9+ [[1]]

---

## Legal & Ethical Notes

⚠️ This library accesses **undocumented internal APIs** of 5ka.ru [[19]]. Use responsibly:

1. **Personal/research use only** — not for commercial scraping without permission
2. **Respect rate limits** — don't overload 5ka.ru servers
3. **Check robots.txt** — `https://5ka.ru/robots.txt`
4. **Attribute data source** if publishing results
5. **Prices and availability are dynamic** — always timestamp your data

For official partnership or bulk data access, contact X5 Group directly: https://5ka.ru/partners/

---

*Based on `pyaterochka-api` library documentation and usage examples [[1]][[18]][[19]]*