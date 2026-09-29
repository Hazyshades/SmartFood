import { AlertCircle } from "lucide-react";

export type EmptyStateVariant = "strict" | "query" | "no-data";

const copyByVariant: Record<EmptyStateVariant, { title: string; message: string }> = {
  strict: {
    title: "Строгие фильтры скрыли все товары",
    message: "Ослабьте фильтры состава: товары с неизвестным составом или неподходящими нутриентами не проходят отбор.",
  },
  query: {
    title: "По запросу ничего не найдено",
    message: "Проверьте написание или введите более короткий запрос.",
  },
  "no-data": {
    title: "В этом разделе пока нет товаров",
    message: "Выберите другой город или сеть, чтобы найти доступные товары.",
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
