import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";

const apiSrcDir = dirname(fileURLToPath(import.meta.url));
const apiRoot = resolve(apiSrcDir, "..");
const workspaceRoot = resolve(apiRoot, "..", "..");

export const envFilePaths = [resolve(apiRoot, ".env"), resolve(workspaceRoot, ".env")];

// Capture values already present in the process (CI, demo:verify, shells).
// File-based config may fill gaps and let API-local .env override the root
// .env, but it must not replace explicit process environment.
const inherited = new Map(
  Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
);

config({ path: resolve(workspaceRoot, ".env") });
config({ path: resolve(apiRoot, ".env"), override: true });

for (const [key, value] of inherited) {
  process.env[key] = value;
}
