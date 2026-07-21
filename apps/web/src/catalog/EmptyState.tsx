import { AlertCircle } from "lucide-react";

export function EmptyState({ strict }: { strict: boolean }) {
  return (
    <div className="empty-state">
      <AlertCircle size={28} />
      <h3>Ничего не найдено</h3>
      <p>{strict ? "Строгие фильтры скрыли товары с неизвестным составом или неподходящими нутриентами." : "Попробуйте изменить город, сеть или поисковый запрос."}</p>
    </div>
  );
}
