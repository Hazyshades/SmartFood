# SmartFood MVP Architecture

SmartFood is structured as a TypeScript monorepo:

- `apps/api`: NestJS API and Prisma schema.
- `apps/web`: Browser web app built with Vite + React.
- `apps/mobile`: Expo React Native MVP.
- `packages/shared`: DTOs, filter contracts, confidence states, presets.
- `packages/ingest`: retailer adapters and normalization pipeline.

## Data Flow

1. Retailer adapters fetch or read raw product observations.
2. `packages/ingest` stores the original payload as a raw snapshot and derives normalized product fields.
3. Prisma seed imports normalized observations into PostgreSQL.
4. API filters products only when data is trusted enough: `confirmed` or `likely`.
5. Mobile renders product cards with flags, reasons, and confidence.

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

- `pyaterochka/product_result.json` as the first Пятёрочка adapter sample.
- `Korotko/out` as the Kuper/METRO batch export.
- Placeholder adapters for Магнит, ВкусВилл, and Дикси behind the same contract.

Camera scanning, OCR, and Честный ЗНАК/Data Matrix are intentionally outside MVP. The schema keeps `barcode` and `/products/by-barcode/:barcode` ready for that later layer.
