import type { NormalizedProductInput } from "@smartfood/ingest";
import {
  DEFAULT_INGEST_INGREDIENTS_COVERAGE_WARN,
  DEFAULT_INGEST_NUTRITION_COVERAGE_WARN,
  hasAnyMacro,
  hasCompleteMacroSet,
  type IngestionQualityReportDto,
  type QualityGateStatus,
} from "@smartfood/shared";

export interface QualityEvaluation {
  qualityGateStatus: QualityGateStatus;
  qualityReport: IngestionQualityReportDto;
}

export function evaluateIngestionQuality(
  products: NormalizedProductInput[],
  counts: { productsUpserted: number; offersUpserted: number; snapshotsCreated: number },
  thresholds: {
    ingredientsCoverageWarn?: number;
    nutritionCoverageWarn?: number;
  } = {},
): QualityEvaluation {
  const ingredientsCoverageWarn = thresholds.ingredientsCoverageWarn ?? DEFAULT_INGEST_INGREDIENTS_COVERAGE_WARN;
  const nutritionCoverageWarn = thresholds.nutritionCoverageWarn ?? DEFAULT_INGEST_NUTRITION_COVERAGE_WARN;

  const uniqueCanonicalKeys = new Set(products.map((product) => product.canonicalKey)).size;
  const duplicateCanonicalKeys = Math.max(0, products.length - uniqueCanonicalKeys);
  const withIngredients = products.filter((product) => Boolean(product.ingredientsText?.trim())).length;
  const withNutrition = products.filter((product) => hasAnyMacro(product.nutrition)).length;
  const withCompleteNutrition = products.filter((product) => hasCompleteMacroSet(product.nutrition)).length;
  const withConfirmedNutrition = products.filter((product) => product.nutrition.confidence === "confirmed").length;
  const denominator = Math.max(products.length, 1);

  const ingredientsCoverage = products.length === 0 ? 0 : withIngredients / denominator;
  const nutritionCoverage = products.length === 0 ? 0 : withNutrition / denominator;
  const completeNutritionCoverage = products.length === 0 ? 0 : withCompleteNutrition / denominator;
  const confirmedNutritionCoverage = products.length === 0 ? 0 : withConfirmedNutrition / denominator;

  const reasons: string[] = [];
  let qualityGateStatus: QualityGateStatus = "pass";

  if (counts.productsUpserted <= 0 || products.length === 0) {
    qualityGateStatus = "fail";
    reasons.push("no products imported");
  } else {
    if (ingredientsCoverage < ingredientsCoverageWarn) {
      qualityGateStatus = "warn";
      reasons.push(`ingredients coverage ${ingredientsCoverage.toFixed(2)} below warn threshold ${ingredientsCoverageWarn}`);
    }
    if (nutritionCoverage < nutritionCoverageWarn) {
      qualityGateStatus = "warn";
      reasons.push(`nutrition coverage ${nutritionCoverage.toFixed(2)} below warn threshold ${nutritionCoverageWarn}`);
    }
    if (duplicateCanonicalKeys > 0) {
      if (qualityGateStatus === "pass") {
        qualityGateStatus = "warn";
      }
      reasons.push(`input contained ${duplicateCanonicalKeys} duplicate canonical keys`);
    }
  }

  if (qualityGateStatus === "pass") {
    reasons.push("coverage thresholds satisfied");
  }

  return {
    qualityGateStatus,
    qualityReport: {
      productCount: counts.productsUpserted,
      offerCount: counts.offersUpserted,
      snapshotCount: counts.snapshotsCreated,
      uniqueCanonicalKeys,
      duplicateCanonicalKeys,
      ingredientsCoverage,
      nutritionCoverage,
      completeNutritionCoverage,
      confirmedNutritionCoverage,
      thresholds: {
        ingredientsCoverageWarn,
        nutritionCoverageWarn,
      },
      reasons,
    },
  };
}
