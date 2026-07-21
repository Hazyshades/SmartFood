export function Chip({
  label,
  selected,
  disabled,
  compact,
  onClick,
}: {
  label: string;
  selected: boolean;
  disabled?: boolean;
  compact?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className={`chip ${selected ? "selected" : ""} ${compact ? "compact" : ""}`} disabled={disabled} onClick={onClick}>
      {label}
    </button>
  );
}
