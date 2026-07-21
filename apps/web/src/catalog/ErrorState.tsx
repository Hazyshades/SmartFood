import { AlertCircle } from "lucide-react";

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="error-state">
      <AlertCircle size={22} />
      <div>
        <strong>Не получилось обновить каталог</strong>
        <p>{message}</p>
      </div>
      <button type="button" onClick={onRetry}>
        Повторить
      </button>
    </div>
  );
}
