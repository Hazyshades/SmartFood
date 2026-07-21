export function Macro({ label, value }: { label: string; value: number }) {
  return (
    <span className="macro">
      <small>{label}</small>
      <b>{Math.round(value * 10) / 10}</b>
    </span>
  );
}
