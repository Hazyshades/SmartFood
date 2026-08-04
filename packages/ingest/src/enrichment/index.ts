export {
  matchBarcodeCandidates,
  scoreCandidate,
  tokenize,
  DEFAULT_MIN_SCORE,
  DEFAULT_MIN_DELTA,
  type BarcodeCandidate,
  type BarcodeMatchResult,
  type BarcodeMatcherOptions,
  type CatalogProductSignature,
} from "./barcode-matcher.js";

export {
  FixtureOffSearcher,
  LiveOffSearcher,
  fixtureSlug,
  type OpenFoodFactsSearcher,
  type SearcherInput,
  type FixtureOffSearcherOptions,
  type LiveOffSearcherOptions,
} from "./off-searcher.js";
