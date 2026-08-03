import { useRef } from "react";
import { AlertCircle } from "lucide-react";

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  const retryButtonRef = useRef<HTMLButtonElement>(null);

  function retry() {
    onRetry();
    requestAnimationFrame(() => retryButtonRef.current?.focus());
  }

  return (
    <div className="error-state" role="alert">
      <AlertCircle size={22} />
      <div>
        <strong>Не получилось обновить каталог</strong>
        <p>{message}</p>
      </div>
      <button ref={retryButtonRef} type="button" onClick={retry}>
        Повторить
      </button>
    </div>
  );
}
