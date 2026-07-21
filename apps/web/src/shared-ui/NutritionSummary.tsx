import type { NutritionDto } from "@smartfood/shared";
import { Macro } from "./Macro.js";

export function NutritionSummary({ nutrition, large = false }: { nutrition: NutritionDto | null | undefined; large?: boolean }) {
  const metrics = [
    { label: large ? "Белок" : "Б", value: nutrition?.proteinPer100g },
    { label: large ? "Жиры" : "Ж", value: nutrition?.fatPer100g },
    { label: large ? "Углеводы" : "У", value: nutrition?.carbsPer100g },
    { label: "ккал", value: nutrition?.kcalPer100g },
  ].filter((metric): metric is { label: string; value: number } => metric.value !== null && metric.value !== undefined);

  return (
    <div className={`macro-row ${large ? "large" : ""}`}>
      {metrics.length ? metrics.map((metric) => <Macro key={metric.label} label={metric.label} value={metric.value} />) : <span className="macro-empty">БЖУ не указано</span>}
    </div>
  );
}
