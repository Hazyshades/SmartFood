export interface TransportResponse {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

export type FetchLike = (input: string, init?: unknown) => Promise<TransportResponse>;

export interface ApiTransportOptions {
  baseUrl: string;
  fetchImpl?: FetchLike;
}

export interface ApiTransport {
  readonly baseUrl: string;
  getJson<T>(path: string): Promise<T>;
}

/**
 * Thin JSON GET helper shared by web and mobile.
 * Intentionally does not validate response bodies; that belongs to the R2 client.
 */
export function createApiTransport(options: ApiTransportOptions): ApiTransport {
  const baseUrl = normalizeBaseUrl(options.baseUrl);
  const fetchImpl: FetchLike = options.fetchImpl ?? (globalThis.fetch as FetchLike);

  return {
    baseUrl,
    async getJson<T>(path: string): Promise<T> {
      const url = joinUrl(baseUrl, path);
      const response = await fetchImpl(url);
      if (!response.ok) {
        throw new Error(`API ${response.status}: ${path}`);
      }
      return (await response.json()) as T;
    },
  };
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, "");
}

function joinUrl(baseUrl: string, path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${baseUrl}${normalizedPath}`;
}
