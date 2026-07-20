import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";

const apiSrcDir = dirname(fileURLToPath(import.meta.url));
const apiRoot = resolve(apiSrcDir, "..");
const workspaceRoot = resolve(apiRoot, "..", "..");

export const envFilePaths = [resolve(apiRoot, ".env"), resolve(workspaceRoot, ".env")];

// Load the monorepo root first, then allow an API-local .env to override it.
config({ path: resolve(workspaceRoot, ".env") });
config({ path: resolve(apiRoot, ".env"), override: true });
