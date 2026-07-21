import type React from "react";
import { X } from "lucide-react";

export function FilterSheet({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="sheet-backdrop">
      <section className="filter-sheet" role="dialog" aria-modal="true" aria-label="Фильтры">
        <div className="sheet-header">
          <h2>Фильтры</h2>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Закрыть фильтры">
            <X size={20} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
