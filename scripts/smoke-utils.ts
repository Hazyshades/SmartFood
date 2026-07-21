import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const scriptsDirectory = dirname(fileURLToPath(import.meta.url));

export const workspaceRoot = resolve(scriptsDirectory, "..");
export const npmExecutable = process.platform === "win32" ? "npm.cmd" : "npm";

export interface SpawnedProcess {
  readonly child: ChildProcess;
  readonly label: string;
}

export interface StartProcessOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  stdio?: "ignore" | "inherit";
}

/**
 * Owns all subprocesses spawned by a smoke command.  npm is invoked directly
 * (instead of through shell operators) so the same code works in PowerShell,
 * POSIX shells, and CI runners.
 */
export class ProcessRegistry {
  private readonly processes = new Set<SpawnedProcess>();
  private cleanupPromise: Promise<void> | undefined;

  start(command: string, args: string[], label: string, options: StartProcessOptions = {}): SpawnedProcess {
    console.log(`\n> ${formatCommand(command, args)}`);

    // Node on Windows cannot CreateProcess .cmd/.bat without a shell, but
    // shell:true also breaks quoted absolute paths such as process.execPath
    // under "C:\\Program Files\\...". Keep the shell only for script wrappers.
    const useWindowsShell = process.platform === "win32" && /\.(cmd|bat)$/iu.test(command);
    const child = spawn(command, args, {
      cwd: options.cwd ?? workspaceRoot,
      env: options.env ?? process.env,
      stdio: options.stdio ?? "inherit",
      windowsHide: true,
      shell: useWindowsShell,
      // On POSIX this gives us a process group, so stopping npm also stops the
      // command that npm launched (for example Vite). Windows uses taskkill.
      detached: process.platform !== "win32",
    });
    const processHandle: SpawnedProcess = { child, label };
    this.processes.add(processHandle);
    child.once("close", () => this.processes.delete(processHandle));

    return processHandle;
  }

  async run(command: string, args: string[], label: string, options: StartProcessOptions = {}): Promise<void> {
    const processHandle = this.start(command, args, label, options);
    const result = await waitForProcess(processHandle.child, processHandle.label);

    if (result.code !== 0) {
      const outcome = result.signal ? `signal ${result.signal}` : `exit code ${result.code ?? "unknown"}`;
      throw new Error(`${label} failed with ${outcome}.`);
    }
  }

  async stopAll(): Promise<void> {
    if (!this.cleanupPromise) {
      this.cleanupPromise = this.stopAllProcesses();
    }
    await this.cleanupPromise;
  }

  private async stopAllProcesses(): Promise<void> {
    const activeProcesses = [...this.processes].reverse();
    for (const processHandle of activeProcesses) {
      await stopProcessTree(processHandle);
    }
  }
}

export function installInterruptCleanup(registry: ProcessRegistry): () => void {
  let handlingSignal = false;

  const handleSignal = (signal: NodeJS.Signals): void => {
    if (handlingSignal) {
      return;
    }
    handlingSignal = true;
    console.error(`Received ${signal}; stopping smoke processes...`);

    void registry
      .stopAll()
      .catch((error: unknown) => {
        console.error("Failed to stop one or more smoke processes:", error);
      })
      .finally(() => {
        process.exit(signal === "SIGINT" ? 130 : 143);
      });
  };

  process.once("SIGINT", handleSignal);
  process.once("SIGTERM", handleSignal);

  return () => {
    process.removeListener("SIGINT", handleSignal);
    process.removeListener("SIGTERM", handleSignal);
  };
}

export function readPort(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) {
    return fallback;
  }

  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`${name} must be an integer between 1 and 65535; received ${JSON.stringify(raw)}.`);
  }
  return port;
}

export function readTimeout(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) {
    return fallback;
  }

  const timeout = Number(raw);
  if (!Number.isInteger(timeout) || timeout < 1) {
    throw new Error(`${name} must be a positive integer; received ${JSON.stringify(raw)}.`);
  }
  return timeout;
}

export function normalizeHttpUrl(value: string, name: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} must be an absolute HTTP(S) URL; received ${JSON.stringify(value)}.`);
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`${name} must use http or https; received ${JSON.stringify(value)}.`);
  }

  url.search = "";
  url.hash = "";
  return url.toString().replace(/\/$/, "");
}

export function endpointUrl(baseUrl: string, path: string): string {
  const baseWithSlash = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return new URL(path.replace(/^\/+/, ""), baseWithSlash).toString();
}

export async function assertPortAvailable(port: number, label: string): Promise<void> {
  await new Promise<void>((resolvePromise, rejectPromise) => {
    const server = createServer();

    server.once("error", (error) => {
      rejectPromise(
        new Error(
          `${label} cannot use port ${port}. Choose another port with the corresponding SMOKE_*_PORT variable.`,
          { cause: error },
        ),
      );
    });

    server.listen(port, "127.0.0.1", () => {
      server.close((error) => {
        if (error) {
          rejectPromise(new Error(`Could not release the availability check for ${label} on port ${port}.`, { cause: error }));
          return;
        }
        resolvePromise();
      });
    });
  });
}

export async function waitForHttpOk(url: string, label: string): Promise<void> {
  const timeoutMs = readTimeout("SMOKE_READY_TIMEOUT_MS", 30_000);
  const pollMs = readTimeout("SMOKE_READY_POLL_MS", 250);
  const deadline = Date.now() + timeoutMs;
  let lastResult = "no response";

  while (Date.now() < deadline) {
    try {
      const response = await fetchWithTimeout(url, Math.min(5_000, Math.max(1, deadline - Date.now())));
      const text = await response.text();
      lastResult = `HTTP ${response.status}${text ? `: ${truncate(text)}` : ""}`;
      if (response.ok) {
        return;
      }
    } catch (error) {
      lastResult = error instanceof Error ? error.message : String(error);
    }

    await sleep(Math.min(pollMs, Math.max(1, deadline - Date.now())));
  }

  throw new Error(`${label} did not become ready at ${url} within ${timeoutMs}ms (last result: ${lastResult}).`);
}

export async function fetchWithTimeout(url: string, timeoutMs = 10_000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  timer.unref();

  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function assertBuiltApiExists(): void {
  const entrypoint = resolve(workspaceRoot, "apps", "api", "dist", "main.js");
  if (!existsSync(entrypoint)) {
    throw new Error(`Built API entrypoint is missing at ${entrypoint}. Run npm run build before the API smoke.`);
  }
}

export function isDirectScript(moduleUrl: string): boolean {
  const entrypoint = process.argv[1];
  return Boolean(entrypoint && resolve(entrypoint) === fileURLToPath(moduleUrl));
}

async function waitForProcess(child: ChildProcess, label: string): Promise<{ code: number | null; signal: NodeJS.Signals | null }> {
  return await new Promise((resolvePromise, rejectPromise) => {
    let settled = false;

    const cleanUpListeners = (): void => {
      child.removeListener("error", onError);
      child.removeListener("close", onClose);
    };
    const onError = (error: Error): void => {
      if (settled) {
        return;
      }
      settled = true;
      cleanUpListeners();
      rejectPromise(new Error(`Could not start ${label}.`, { cause: error }));
    };
    const onClose = (code: number | null, signal: NodeJS.Signals | null): void => {
      if (settled) {
        return;
      }
      settled = true;
      cleanUpListeners();
      resolvePromise({ code, signal });
    };

    child.once("error", onError);
    child.once("close", onClose);
  });
}

async function stopProcessTree(processHandle: SpawnedProcess): Promise<void> {
  const { child, label } = processHandle;
  if (hasExited(child) || !child.pid) {
    return;
  }

  console.log(`Stopping ${label} (pid ${child.pid})...`);

  if (process.platform === "win32") {
    await killWindowsProcessTree(child.pid);
  } else {
    signalProcessGroup(child, "SIGTERM");
  }

  if (await waitForExit(child, 5_000)) {
    return;
  }

  console.warn(`${label} did not stop gracefully; forcing termination.`);
  if (process.platform === "win32") {
    await killWindowsProcessTree(child.pid);
  } else {
    signalProcessGroup(child, "SIGKILL");
  }
  await waitForExit(child, 2_000);
}

function signalProcessGroup(child: ChildProcess, signal: NodeJS.Signals): void {
  if (!child.pid) {
    return;
  }

  try {
    process.kill(-child.pid, signal);
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
    if (code === "ESRCH") {
      return;
    }
    try {
      child.kill(signal);
    } catch (fallbackError) {
      const fallbackCode = fallbackError && typeof fallbackError === "object" && "code" in fallbackError ? fallbackError.code : undefined;
      if (fallbackCode !== "ESRCH") {
        throw fallbackError;
      }
    }
  }
}

async function killWindowsProcessTree(pid: number): Promise<void> {
  await new Promise<void>((resolvePromise) => {
    const taskkill = spawn("taskkill.exe", ["/pid", String(pid), "/t", "/f"], {
      stdio: "ignore",
      windowsHide: true,
    });
    taskkill.once("error", () => resolvePromise());
    taskkill.once("close", () => resolvePromise());
  });
}

async function waitForExit(child: ChildProcess, timeoutMs: number): Promise<boolean> {
  if (hasExited(child)) {
    return true;
  }

  return await new Promise((resolvePromise) => {
    const timer = setTimeout(() => {
      child.removeListener("close", onClose);
      resolvePromise(false);
    }, timeoutMs);
    timer.unref();

    const onClose = (): void => {
      clearTimeout(timer);
      resolvePromise(true);
    };
    child.once("close", onClose);
  });
}

function hasExited(child: ChildProcess): boolean {
  return child.exitCode !== null || child.signalCode !== null;
}

function formatCommand(command: string, args: string[]): string {
  return [command, ...args].map((part) => (/[\s"]/u.test(part) ? JSON.stringify(part) : part)).join(" ");
}

function truncate(value: string, maxLength = 300): string {
  return value.length > maxLength ? `${value.slice(0, maxLength)}…` : value;
}
