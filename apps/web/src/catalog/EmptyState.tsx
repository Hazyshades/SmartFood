import { AlertCircle } from "lucide-react";

export type EmptyStateVariant = "strict" | "query" | "no-data";

const copyByVariant: Record<EmptyStateVariant, { title: string; message: string }> = {
  strict: {
    title: "Строгие фильтры скрыли все товары",
    message: "Ослабьте health-фильтры: товары с неизвестным составом или неподходящими нутриентами не проходят отбор.",
  },
  query: {
    title: "По запросу ничего не найдено",
    message: "Проверьте написание или попробуйте более короткий поисковый запрос.",
  },
  "no-data": {
    title: "В этом разделе пока нет товаров",
    message: "Попробуйте выбрать другой город или сеть — мы продолжаем обновлять каталог.",
  },
};

export function EmptyState({ variant }: { variant: EmptyStateVariant }) {
  const copy = copyByVariant[variant];

  return (
    <div className="empty-state" role="status" aria-live="polite">
      <AlertCircle size={28} />
      <h3>{copy.title}</h3>
      <p>{copy.message}</p>
    </div>
  );
}
