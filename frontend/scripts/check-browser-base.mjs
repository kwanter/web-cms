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

const { loadEnvConfig } = nextEnv;

const KEY = "NEXT_PUBLIC_BACKEND_API_BASE_URL";

const { loadedEnvFiles } = loadEnvConfig(process.cwd(), false, {
  info: () => {},
  error: (message) => console.error(message),
});

let parsed = null;
let host = null;
const raw = process.env[KEY];
if (raw) {
  try {
    parsed = new URL(raw);
    host = parsed.hostname.toLowerCase();
  } catch {
    parsed = null;
  }
}

const LOOPBACK = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|::1)$/;
// loadEnvConfig resolves files first-wins (.env.production.local > .env.local
// > .env.production > .env), with pre-existing process.env beating them all.
const keyFile = loadedEnvFiles.find(
  (file) => file?.env && Object.prototype.hasOwnProperty.call(file.env, KEY),
)?.path;

if (!parsed || parsed.protocol !== "http:" && parsed.protocol !== "https:") {
  console.error(`[browser-base] FAIL: ${KEY} is missing or not an absolute http(s) URL (key present in: ${keyFile ?? "environment only"}).`);
  console.error("[browser-base] A production artifact without a real browser API base bakes the inert loopback default.");
  process.exit(1);
}

if (!parsed.pathname.replace(/\/+$/, "").endsWith("/api/v1")) {
  console.error(`[browser-base] FAIL: ${KEY} must end with "/api/v1" (got ${parsed.origin}${parsed.pathname}).`);
  console.error("[browser-base] The browser/admin base and the server signed-read base (/api/v1/public) are different contracts.");
  process.exit(1);
}

if (LOOPBACK.test(host)) {
  console.error(`[browser-base] FAIL: ${KEY} resolves to ${parsed.origin} (key present in: ${keyFile ?? "environment only"}).`);
  console.error("[browser-base] A production artifact must not bake a loopback admin API base — browser calls would hit localhost and fail CORS.");
  console.error(`[browser-base] Re-run with ${KEY}=<https base ending in /api/v1>, or remove the .env.local override.`);
  process.exit(1);
}

console.log(`[browser-base] OK: ${parsed.origin}${parsed.pathname}`);
