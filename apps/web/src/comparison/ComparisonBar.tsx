import { Scale, X } from "lucide-react";
import { useComparisonSelection } from "./selection-context.js";

export function ComparisonBar({ onCompare }: { onCompare: () => void }) {
  const { selection, clear, canOpen } = useComparisonSelection();

  return (
    <footer className="comparison-bar" aria-label="Сравнение товаров">
      <span>{selection.length} {selection.length === 1 ? "товар выбран" : "товара выбрано"}</span>
      <div className="comparison-bar-actions">
        <button className="comparison-open-button" type="button" onClick={onCompare} disabled={!canOpen}>
          <Scale size={18} />
          Сравнить
        </button>
        <button className="comparison-clear-button" type="button" onClick={clear} aria-label="Очистить выбор для сравнения">
          <X size={18} />
          Очистить
        </button>
      </div>
    </footer>
  );
}
