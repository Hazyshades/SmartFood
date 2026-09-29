import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/**
 * A Vite build bakes `import.meta.env` values into the bundle, so a missing
 * VITE_API_URL is not a runtime problem — it silently ships
 * `http://localhost:3000` and every visitor's browser calls their own machine.
 * That failure only shows up in production, so fail the deploy where it can
 * still be fixed instead.
 */
const isVercelBuild = process.env.VERCEL === "1";
const apiUrl = process.env.VITE_API_URL?.trim();

if (isVercelBuild && !apiUrl) {
  throw new Error(
    "VITE_API_URL is not set for this Vercel build. The bundle would hard-code " +
      "http://localhost:3000 and the deployed site could never load catalogue data. " +
      "Set VITE_API_URL in the project's environment variables and redeploy — note " +
      "that the value is baked in at build time, so an existing preview must be rebuilt.",
  );
}

if (isVercelBuild && apiUrl?.startsWith("http://")) {
  throw new Error(
    `VITE_API_URL must be https in production, got ${apiUrl}. A Vercel page is served over ` +
      "https, and a browser blocks the http request to the API as mixed content.",
  );
}

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
  },
});
