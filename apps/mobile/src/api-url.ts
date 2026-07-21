const defaultApiUrl = "http://localhost:3000";

export function resolveApiUrl(value: string | undefined): string {
  const normalized = value?.trim().replace(/\/+$/, "");
  return normalized || defaultApiUrl;
}
