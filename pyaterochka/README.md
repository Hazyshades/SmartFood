# Пятёрочка catalog export layout

Canonical ingest input (consumer path): `pyaterochka/out/`

```text
pyaterochka/out/
  manifest.json                 # sap_code, cityId, fetchedAt, source
  <category-slug>/batch-*.json  # category product batches
```

## manifest.json

- `source` — export provenance label (e.g. `5ka-catalog-export`)
- `cityId` — SmartFood city id (`moscow`)
- `sap_code` — reference store SAP (seed uses `35XY`)
- `fetchedAt` — ISO-8601 export timestamp

## Category batch JSON

- `source`, `fetched_at`, `sap_code`
- `category`: `{ id, name, slug? }`
- `products`: array of detail envelopes compatible with the former sample:
  - `status`, `ok`, `url`
  - `payload.plu`, `payload.name`, prices/availability/ingredients/nutrients/...
  - `sap_code`, `source_page_url`

Duplicate PLUs across categories are merged by the catalog adapter (string PLU identity).

`product_result.json` remains a single-PLU debug artifact and is **not** the default ingest source.
