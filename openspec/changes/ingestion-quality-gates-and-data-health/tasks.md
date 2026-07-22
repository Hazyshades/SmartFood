## 1. Schema and shared contracts

- [x] 1.1 Add  +  to  with migration
- [x] 1.2 Add shared DTOs/types for gate status and data-health report

## 2. Honest confidence

- [x] 2.1 Implement shared/ingest helper for nutrition confidence (partial/complete/conflict)
- [x] 2.2 Update 5ka/text/merge (+ Korotko normalize) to use honest rules
- [x] 2.3 Add/adjust unit tests for partial != confirmed and conflict merge

## 3. Quality gates in writer

- [x] 3.1 Compute coverage metrics from imported batch and persist gate+report on run finalize
- [x] 3.2 Extend catalog-writer unit tests for pass/warn/fail gates

## 4. Data-health API

- [x] 4.1 Add  controller/service wired in 
- [x] 4.2 Add unit/smoke-level tests for report shaping
- [x] 4.3 Document endpoint + remaining #13 closure in architecture/local-demo/roadmap

## 5. Verification

- [x] 5.1 
- [x] 5.2 
> smartfood-main@0.1.0 test:unit
> npm run check:scripts && npm --workspace @smartfood/shared run test && npm --workspace @smartfood/ingest run test && npm --workspace @smartfood/api run test && npm --workspace @smartfood/mobile run test && npm --workspace @smartfood/web run test


> smartfood-main@0.1.0 check:scripts
> tsc -p tsconfig.scripts.json --noEmit


> @smartfood/shared@0.1.0 test
> vitest run --config vitest.config.ts --passWithNoTests


 RUN  v3.2.4 C:/github/0. Main/SmartFood/packages/shared

 ✓ src/api/__tests__/transport.test.ts (2 tests) 7ms
 ✓ src/api/__tests__/build-product-query.test.ts (2 tests) 5ms
 ✓ src/__tests__/freshness.test.ts (1 test) 2ms

 Test Files  3 passed (3)
      Tests  5 passed (5)
   Start at  08:56:12
   Duration  590ms (transform 83ms, setup 0ms, collect 229ms, tests 15ms, environment 0ms, prepare 334ms)


> @smartfood/ingest@0.1.0 test
> vitest run --config vitest.config.ts


 RUN  v3.2.4 C:/github/0. Main/SmartFood/packages/ingest

 ✓ src/__tests__/default-source-paths.test.ts (1 test) 2ms
 ✓ src/__tests__/normalization.test.ts (6 tests) 56ms
 ✓ src/__tests__/adapters.test.ts (5 tests) 543ms
   ✓ retailer adapters > parses the existing Korotko export and keeps composition/images  499ms

 Test Files  3 passed (3)
      Tests  12 passed (12)
   Start at  08:56:14
   Duration  1.34s (transform 179ms, setup 0ms, collect 654ms, tests 602ms, environment 0ms, prepare 389ms)


> @smartfood/api@0.1.0 test
> vitest run --config vitest.config.ts --passWithNoTests


 RUN  v3.2.4 C:/github/0. Main/SmartFood/apps/api

 ✓ src/ingestion/catalog-writer.spec.ts (2 tests) 13ms
 ✓ src/products/offer-freshness.spec.ts (3 tests) 7ms
 ✓ src/products/query.spec.ts (2 tests) 9ms

 Test Files  3 passed (3)
      Tests  7 passed (7)
   Start at  08:56:17
   Duration  1.04s (transform 152ms, setup 0ms, collect 661ms, tests 28ms, environment 1ms, prepare 632ms)


> @smartfood/mobile@0.1.0 test
> vitest run --config vitest.config.ts


 RUN  v3.2.4 C:/github/0. Main/SmartFood/apps/mobile

 ✓ src/api-url.test.ts (2 tests) 2ms
 ✓ src/navigation/catalogue-navigation.test.ts (3 tests) 3ms

 Test Files  2 passed (2)
      Tests  5 passed (5)
   Start at  08:56:19
   Duration  621ms (transform 49ms, setup 0ms, collect 66ms, tests 5ms, environment 0ms, prepare 267ms)


> @smartfood/web@0.1.0 test
> vitest run --config vitest.config.ts


 RUN  v3.2.4 C:/github/0. Main/SmartFood/apps/web

 ✓ src/api-url.test.ts (2 tests) 3ms

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Start at  08:56:21
   Duration  563ms (transform 48ms, setup 0ms, collect 40ms, tests 3ms, environment 0ms, prepare 150ms)
