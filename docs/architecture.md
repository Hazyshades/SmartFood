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

```powershell
docker compose up -d
copy .env.example .env
npm install
npm run db:migrate
npm run db:seed
npm run dev:api
npm run dev:web
npm run dev:mobile
```

The mobile app reads `EXPO_PUBLIC_API_URL`; Android emulators usually need `http://10.0.2.2:3000` instead of `localhost`.
The web app reads `VITE_API_URL` and defaults to `http://localhost:3000`. Vite starts on `http://localhost:5173`; if that port is busy it will choose the next free port.

## Ingestion Scope

Default fixtures live under the repository root (or `SMARTFOOD_DATA_ROOT` when set):

- `pyaterochka/product_result.json` as the first Пятёрочка adapter sample.
- `Korotko/out` as the Kuper/METRO batch export.
- Placeholder adapters for Магнит, ВкусВилл, and Дикси behind the same contract.

`kuper/data` is a historical archive only: the app and seed do not read it.
Camera scanning, OCR, and Честный ЗНАК/Data Matrix are intentionally outside MVP. The schema keeps `barcode` and `/products/by-barcode/:barcode` ready for that later layer.
