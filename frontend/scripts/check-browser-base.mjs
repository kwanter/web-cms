#!/usr/bin/env node
/**
 * Browser API base guard for production build targets.
 *
 * Resolves NEXT_PUBLIC_BACKEND_API_BASE_URL exactly like `next build` does
 * (via @next/env, same .env precedence) and aborts when the value that would
 * be baked into client chunks is missing, malformed, or loopback. Local dev
 * overrides in .env.local silently win over .env.production during manual
 * builds, shipping an admin SPA whose fetches go to http://localhost:8000
 * and fail CORS on every real domain.
 *
 * Exit codes:
 *   0 — resolved base is an absolute http(s) URL on a non-loopback host
 *   1 — missing, malformed, or loopback base (build must abort)
 */

import nextEnv from "@next/env";

import { readReleaseOrigins } from "./release-origins.mjs";

const { loadEnvConfig } = nextEnv;

const KEY = "NEXT_PUBLIC_BACKEND_API_BASE_URL";

const { loadedEnvFiles } = loadEnvConfig(process.cwd(), false, {
  info: () => {},
  error: (message) => console.error(message),
});

try {
  const selected = readReleaseOrigins(process.env);
  console.log(`[browser-base] OK: ${selected.base}`);
} catch (error) {
  const keyFile = loadedEnvFiles.find((file) => file?.env && Object.hasOwn(file.env, error.key || KEY))?.path;
  console.error(`[browser-base] FAIL: ${error.message} (key present in: ${keyFile ?? "environment only"}).`);
  process.exitCode = 1;
}
