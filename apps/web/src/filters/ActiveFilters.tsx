import { X } from "lucide-react";
import type { ActiveFilter } from "./types.js";

export function ActiveFilters({ filters }: { filters: ActiveFilter[] }) {
  if (!filters.length) {
    return (
      <div className="active-filters">
        <span className="active-filter muted">Без активных фильтров</span>
      </div>
    );
  }

  return (
    <div className="active-filters" aria-label="Активные фильтры">
      {filters.map((filter) => (
        <span key={filter.id} className={`active-filter ${filter.tone === "solid" ? "solid" : ""}`}>
          {filter.label}
          {filter.onRemove ? (
            <button type="button" onClick={filter.onRemove} aria-label={`Убрать фильтр ${filter.label}`}>
              <X size={13} />
            </button>
          ) : null}
        </span>
      ))}
    </div>
  );
}
