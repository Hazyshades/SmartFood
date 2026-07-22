import { resolve } from "node:path";
import {
  ProcessRegistry,
  assertBuiltApiExists,
  assertPortAvailable,
  endpointUrl,
  installInterruptCleanup,
  isDirectScript,
  npmExecutable,
  readPort,
  waitForHttpOk,
  workspaceRoot,
} from "./smoke-utils.js";

const defaultApiPort = 3100;
const defaultWebPort = 4173;

/**
 * Runs the complete non-destructive demo sequence. Database availability is a
 * caller concern (Compose locally and a PostgreSQL service in CI); this command
 * only migrates and seeds the configured DATABASE_URL.
 */
async function verifyDemo(): Promise<void> {
  const apiPort = readPort("SMOKE_API_PORT", defaultApiPort);
  const webPort = readPort("SMOKE_WEB_PORT", defaultWebPort);
  if (apiPort === webPort) {
    throw new Error("SMOKE_API_PORT and SMOKE_WEB_PORT must use different ports.");
  }

  const apiUrl = `http://127.0.0.1:${apiPort}`;
  const webUrl = `http://127.0.0.1:${webPort}`;
  const smokeEnvironment: NodeJS.ProcessEnv = {
    ...process.env,
    SMOKE_API_PORT: String(apiPort),
    SMOKE_WEB_PORT: String(webPort),
    SMOKE_API_URL: apiUrl,
    SMOKE_WEB_URL: webUrl,
  };

  const registry = new ProcessRegistry();
  const removeInterruptCleanup = installInterruptCleanup(registry);
  try {
    // Keep each command explicit rather than relying on shell chaining. This
    // makes the order observable and gives Windows the same behavior as CI.
    await registry.run(npmExecutable, ["run", "build"], "workspace build", { env: smokeEnvironment });
    await registry.run(npmExecutable, ["run", "test"], "workspace tests", { env: smokeEnvironment });
    await registry.run(npmExecutable, ["run", "db:migrate"], "database migration", { env: smokeEnvironment });
    await registry.run(npmExecutable, ["run", "db:seed"], "database seed", { env: smokeEnvironment });

    assertBuiltApiExists();
    await assertPortAvailable(apiPort, "SmartFood API smoke");
    registry.start(process.execPath, [resolve(workspaceRoot, "apps", "api", "dist", "main.js")], "SmartFood API", {
      env: { ...smokeEnvironment, PORT: String(apiPort) },
    });
    await waitForHttpOk(endpointUrl(apiUrl, "v1/cities"), "SmartFood API");
    await registry.run(npmExecutable, ["run", "smoke:api"], "API smoke", { env: smokeEnvironment });

    // Rebuild after the smoke API is available so Vite embeds this dedicated
    // origin instead of a developer's default API port into the preview asset.
    await registry.run(npmExecutable, ["--workspace", "@smartfood/web", "run", "build"], "web build for smoke", {
      env: { ...smokeEnvironment, VITE_API_URL: apiUrl },
    });

    await assertPortAvailable(webPort, "SmartFood web smoke");
    registry.start(
      npmExecutable,
      ["--workspace", "@smartfood/web", "run", "preview", "--", "--port", String(webPort)],
      "SmartFood web preview",
      { env: smokeEnvironment },
    );
    await waitForHttpOk(webUrl, "SmartFood web preview");
    await registry.run(npmExecutable, ["run", "smoke:web"], "web browser smoke", { env: smokeEnvironment });

    console.log("Demo verification passed.");
  } finally {
    await registry.stopAll();
    removeInterruptCleanup();
  }
}

if (isDirectScript(import.meta.url)) {
  verifyDemo().catch((error: unknown) => {
    console.error("Demo verification failed:", error);
    process.exitCode = 1;
  });
}
