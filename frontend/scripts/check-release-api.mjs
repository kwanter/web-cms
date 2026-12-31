// Only the protected release job runs this command. Load the application's
// TypeScript transport with Node's react-server export condition.
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createJiti } from "jiti";

import { readReleaseOrigins } from "./release-origins.mjs";

export async function verifyReleaseApi() {
  readReleaseOrigins(process.env);
  if (!process.env.PRODUCTION_API_URL || process.env.BACKEND_API_BASE_URL !== process.env.PRODUCTION_API_URL) {
    throw new Error("Signed API base must match the selected production origin.");
  }
  if (process.env.BACKEND_API_KEY_ID !== "build-v1") {
    throw new Error("Release requests must use build-v1.");
  }
  const load = createJiti(import.meta.url, {
    alias: {
      "@": resolve(import.meta.dirname, "../src"),
      "server-only": createRequire(import.meta.url).resolve("server-only"),
    },
  });
  const api = load("../src/lib/cms-transport.ts");
  api.resolveCredential("runtime");
  try {
    const result = await api.signedCmsRequestWithRetry({ path: "chrome", credential: "build-v1" });
    if (!result?.navigation || !result?.settings) throw new Error("Invalid chrome response");
  } catch (error) {
    if (error instanceof api.ApiAuthError || error.status === 403) {
      throw new Error(`Signed CMS access rejected (HTTP ${error.status ?? 401}). Check build credentials and access policy.`);
    }
    // Never print a server response, headers or an upstream exception.
    throw new Error("Signed CMS preflight failed. Check availability and the chrome response contract.");
  }
}

if (resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  try {
    await verifyReleaseApi();
    console.log("Signed CMS preflight passed.");
  } catch (error) {
    console.error("::error::" + error.message);
    process.exitCode = 1;
  }
}
