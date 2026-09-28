/**
 * Returns `null` when no API is configured, so callers can choose a fallback
 * instead of silently talking to localhost from a deployed browser.
 */
export function resolveApiUrl(value: string | undefined): string | null {
  const normalized = value?.trim().replace(/\/+$/, "");
  return normalized ? normalized : null;
}
