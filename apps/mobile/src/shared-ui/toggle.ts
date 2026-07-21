export function toggleArray<T>(values: T[], value: T, setValues: (next: T[]) => void) {
  setValues(values.includes(value) ? values.filter((x) => x !== value) : [...values, value]);
}
