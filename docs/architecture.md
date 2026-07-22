# SmartFood MVP Architecture

SmartFood is structured as a TypeScript monorepo:

- `apps/api`: NestJS API and Prisma schema.
- `apps/web`: Browser web app built with Vite + React.
- `apps/mobile`: Expo React Native MVP.
- `packages/shared`: DTOs, filter contracts, confidence states, presets.
- `packages/ingest`: retailer adapters and normalization pipeline (Prisma-free).

## Data Flow

1. Retailer adapters fetch or read raw product observations.
2. `packages/ingest` derives normalized product fields from raw payloads.
3. `apps/api` persists catalogue data through a shared idempotent writer:
   - `npm run db:seed` upserts reference data, then calls the writer;
   - `npm run ingest:catalog` re-imports fixtures/`SMARTFOOD_DATA_ROOT` without wiping offers/snapshots.
4. Each import creates an `IngestionRun`, upserts the current `ProductOffer` by `(productId, cityId, retailerCode)`, and appends an `OfferObservation` price/availability history row.
5. API offer DTOs include derived `freshness` (`fresh`/`stale`/`unknown`) from `observedAt` and `OFFER_FRESHNESS_MAX_AGE_HOURS` (default 72h).
6. API filters products only when data is trusted enough: `confirmed` or `likely`.
7. Mobile/web render product cards with flags, reasons, confidence, and offer freshness timestamps.

Public HTTP routes are served under `/v1` (e.g. `GET /v1/products`, `GET /v1/data-health?cityId=moscow`). Catalogue list filtering/sort/pagination runs in PostgreSQL; web/mobile use a shared runtime-validated `/v1` client.

## Local Start

For the reproducible clean-clone and CI-equivalent walkthrough, see
[`docs/local-demo.md`](local-demo.md). The command sequence below is for
running the clients manually after the database has been prepared.

```powershell
npm ci
Copy-Item apps/api/.env.example apps/api/.env
docker compose up -d --wait postgres
npm run demo:prepare
npm run dev:api
npm run dev:web
npm run dev:mobile
```

The mobile app reads `EXPO_PUBLIC_API_URL`; Android emulators usually need `http://10.0.2.2:3000` instead of `localhost`.
The web app reads `VITE_API_URL` and defaults to `http://localhost:3000`. Vite starts on `http://localhost:5173`; if that port is busy it will choose the next free port.

## Ingestion Scope

The initial import includes:

- `pyaterochka/out` as the Пятёрочка multi-product catalog export (compact fixtures in Git; full dumps via `SMARTFOOD_DATA_ROOT`).
- `Korotko/out` as the Kuper/METRO batch export.
- Placeholder adapters for Магнит, ВкусВилл, and Дикси behind the same contract.
- **BREAKING:** default ingest no longer reads `pyaterochka/product_result.json`; that file remains a single-PLU debug artifact from `fetch_product.py`.

Camera scanning, OCR, and Честный ЗНАК/Data Matrix are intentionally outside MVP. The schema keeps `barcode` and `/v1/products/by-barcode/:barcode` ready for that later layer.
