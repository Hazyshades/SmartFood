/**
 * Minimal storage adapter for the anonymous install id. Kept sync-friendly so
 * both localStorage (web) and simple in-memory holders (mobile) can plug in
 * without introducing async APIs into the analytics client. Persistence is a
 * platform concern: the shared package deliberately owns neither.
 */
export interface InstallStorage {
  read(): string | null;
  write(id: string): void;
}

export interface ResolveInstallIdOptions {
  storage?: InstallStorage;
  randomUUID?: () => string;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Returns a persisted install id if the caller provided storage, otherwise a
 * fresh UUID that lives only for the current process. Never blocks and never
 * touches the network, so it is safe to call synchronously at boot.
 */
export function resolveInstallId(options: ResolveInstallIdOptions = {}): string {
  const random = options.randomUUID ?? defaultRandomUUID;
  const stored = options.storage?.read();
  if (stored && UUID_PATTERN.test(stored)) {
    return stored;
  }
  const id = random();
  options.storage?.write(id);
  return id;
}

/**
 * Prefers the platform CSPRNG (browser, Node ≥ 22, Hermes with polyfill). Falls
 * back to a Math.random UUID v4 shape for RN runtimes that ship without
 * `crypto.randomUUID` — collision odds are acceptable for beta analytics only.
 * Exported so both the client and app-provided storage adapters share one
 * randomness policy.
 */
export function defaultRandomUUID(): string {
  const globalScope: unknown = globalThis;
  if (globalScope !== null && typeof globalScope === "object" && "crypto" in globalScope) {
    const cryptoValue = (globalScope as { crypto: unknown }).crypto;
    if (cryptoValue !== null && typeof cryptoValue === "object" && "randomUUID" in cryptoValue) {
      const maybeRandomUUID = (cryptoValue as { randomUUID: unknown }).randomUUID;
      if (typeof maybeRandomUUID === "function") {
        return (maybeRandomUUID as () => string).call(cryptoValue);
      }
    }
  }
  const bytes = new Array<number>(16);
  for (let i = 0; i < 16; i += 1) {
    bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.map((byte) => byte.toString(16).padStart(2, "0"));
  return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10, 16).join("")}`;
}
