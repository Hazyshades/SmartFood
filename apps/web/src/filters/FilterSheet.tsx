import type React from "react";
import { X } from "lucide-react";
import { useDialog } from "../shared-ui/index.js";

export function FilterSheet({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  const { panelRef, state, requestClose } = useDialog<HTMLElement>(onClose);

  return (
    <div
      className="sheet-backdrop"
      data-state={state}
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <section className="filter-sheet" ref={panelRef} role="dialog" aria-modal="true" aria-label="Фильтры">
        <div className="sheet-header">
          <h2>Фильтры</h2>
          <button className="icon-button" type="button" onClick={requestClose} aria-label="Закрыть фильтры">
            <X size={20} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
