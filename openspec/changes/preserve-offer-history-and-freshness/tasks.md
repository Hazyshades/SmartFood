## 1. Schema and OpenSpec

- [x] 1.1 Add `OfferObservation` model and relations/indexes
- [x] 1.2 Create Prisma migration `offer_observation_history`
- [x] 1.3 Write proposal/design/specs for this narrow #13 slice

## 2. Ingestion writer

- [x] 2.1 Append `OfferObservation` on every current-offer upsert
- [x] 2.2 Extend unit tests for history growth across re-imports

## 3. Freshness API signal

- [x] 3.1 Add shared freshness helpers/types and extend `ProductOfferDto`
- [x] 3.2 Map freshness in `ProductsService` using configurable max-age hours
- [x] 3.3 Document `OFFER_FRESHNESS_MAX_AGE_HOURS` in API `.env.example`

## 4. Client + docs

- [x] 4.1 Show freshness/timestamp on web product offer cards
- [x] 4.2 Update architecture + roadmap progress/queue notes for this slice
- [x] 4.3 Run unit tests / OpenSpec validate and ship PR for #13 progress
