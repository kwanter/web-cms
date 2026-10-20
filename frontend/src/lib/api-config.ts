/**
 * Canonical API URL contract for the public CMS frontend.
 *
 * This is the single "approved resolver/config module" where backend URL
 * environment variables may be read. Every other module MUST consume these
 * helpers instead of reading `process.env` directly, so the contract is
 * enforced in one place. See the public-cms-isr tech plan, "Canonical URL
 * contract and migration inventory".
 *
 * Contract:
 *
 * | Value                              | Visibility     | Canonical suffix |
 * | ---------------------------------- | -------------- | ---------------- |
 * | BACKEND_API_BASE_URL               | Server-only    | /api/v1/public   |
 * | BACKEND_API_SHARED_SECRET          | Server-only    | n/a              |
 * | NEXT_PUBLIC_BACKEND_API_BASE_URL   | Browser        | /api/v1          |
 * | NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL  | Browser        | origin only      |
 * | FRONTEND_URL                       | Server/runtime | frontend origin  |
 * | CMS_FRONTEND_URL                   | Server/runtime | frontend origin  |
 *
 * `FRONTEND_URL` is the public frontend origin only (identity, CORS, sessions,
 * previews). It is NEVER used for backend API discovery. Production never
 * derives a backend API URL from `FRONTEND_URL`.
 *
 * `CMS_FRONTEND_URL` is the credentialed CMS frontend origin (the `admin`
 * host). It is used for host routing and host-scoped CSP only — never for API
 * discovery.
 *
 * `NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL` is the PUBLIC media origin (the public
 * API/storage host). Public images and videos resolve against it. It is a
 * separate responsibility from `NEXT_PUBLIC_BACKEND_API_BASE_URL`, which is
 * the CMS/admin API origin — conflating the two is what the CMS origin
 * isolation change removes.
 *
 * This module intentionally reads NO secret. The HMAC secret stays in
 * `cms-transport.ts`. Only URL origin strings live here, so the module is
 * safe for both server and browser bundling.
 */

/** Canonical server signed-CMS-read base suffix. */
export const SERVER_API_SUFFIX = "/api/v1/public";

/** Canonical browser/admin/auth API base suffix. */
export const BROWSER_API_SUFFIX = "/api/v1";

/** Inert loopback defaults used only when the relevant env var is unset. */
const DEFAULT_SERVER_BASE = `http://localhost:8000${SERVER_API_SUFFIX}`;
const DEFAULT_BROWSER_BASE = `http://localhost:8000${BROWSER_API_SUFFIX}`;
const DEFAULT_PUBLIC_MEDIA_BASE = "http://localhost:8000";

/**
 * Thrown when a configured URL violates the canonical contract (wrong
 * protocol, non-absolute, or wrong suffix). Messages are intentionally
 * free of raw env values, userinfo, query data, and credential-like
 * material so they are safe for logs and test snapshots.
 */
export class ApiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiConfigError";
  }
}

/**
 * Safe classification of a malformed raw env value. Never returns the
 * raw string itself — only a short, non-sensitive category token for
 * operator guidance.
 */
function classifyMalformedUrl(raw: string): string {
  if (!raw || !raw.trim()) return "empty";
  if (/[\r\n]/.test(raw)) return "contains-control-characters";
  // Absolute with credentials (user:pass@host) — never echo userinfo.
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\/[^/@\s]+@/.test(raw)) {
    return "contains-userinfo";
  }
  if (raw.includes("?") || raw.includes("#")) return "contains-query-or-fragment";
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(raw)) return "not-absolute";
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return "unsupported-protocol";
    }
    if (url.username || url.password) return "contains-userinfo";
    if (url.search || url.hash) return "contains-query-or-fragment";
    return "malformed";
  } catch {
    return "unparseable";
  }
}

function toAbsoluteUrl(raw: string, varName: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ApiConfigError(
      `${varName} must be an absolute http(s) URL (${classifyMalformedUrl(raw)}).`,
    );
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ApiConfigError(
      `${varName} must use http or https (${classifyMalformedUrl(raw)}).`,
    );
  }

  // Credentials in the URL are never accepted and never echoed.
  if (url.username || url.password) {
    throw new ApiConfigError(
      `${varName} must not include credentials (${classifyMalformedUrl(raw)}).`,
    );
  }

  // Reject URLs that carry a query or fragment — backend base URLs never do,
  // and silently dropping them would mask a misconfiguration.
  if (url.search || url.hash) {
    throw new ApiConfigError(
      `${varName} must not include a query or fragment (${classifyMalformedUrl(raw)}).`,
    );
  }

  return url;
}

/** Strip all trailing slashes so suffix checks are unambiguous. */
function normalizeTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

function normalizeUrl(raw: string, varName: string): string {
  const url = toAbsoluteUrl(raw, varName);
  // pathname always begins with "/"; origin has no trailing slash.
  // Using origin+pathname (not href) ensures userinfo is never carried.
  return normalizeTrailingSlash(`${url.origin}${url.pathname}`);
}

/**
 * Server-only signed CMS read base. Reads `BACKEND_API_BASE_URL`, normalizes
 * trailing slashes, and enforces the `/api/v1/public` suffix.
 *
 * Falls back to the inert loopback default only when the variable is unset.
 * A present-but-malformed value throws `ApiConfigError` rather than silently
 * calling the wrong endpoint.
 *
 * Resolved lazily (per call) so runtime env changes take effect without a
 * module reload and tests can vary it.
 */
export function getServerApiBase(): string {
  const raw = process.env.BACKEND_API_BASE_URL;
  if (!raw) {
    return DEFAULT_SERVER_BASE;
  }

  const normalized = normalizeUrl(raw, "BACKEND_API_BASE_URL");
  if (!normalized.endsWith(SERVER_API_SUFFIX)) {
    throw new ApiConfigError(
      `BACKEND_API_BASE_URL must end with "${SERVER_API_SUFFIX}". ` +
        `Update the server environment so the base points at the public CMS read prefix.`,
    );
  }
  return normalized;
}

/**
 * Browser-visible admin/auth API base. Reads
 * `NEXT_PUBLIC_BACKEND_API_BASE_URL`, normalizes trailing slashes, and
 * enforces the `/api/v1` suffix — NOT `/api/v1/public`, which is the
 * server-only signed-read prefix.
 */
export function getBrowserApiBase(): string {
  const raw = process.env.NEXT_PUBLIC_BACKEND_API_BASE_URL;
  if (!raw) {
    return DEFAULT_BROWSER_BASE;
  }

  const normalized = normalizeUrl(raw, "NEXT_PUBLIC_BACKEND_API_BASE_URL");
  if (normalized.endsWith(SERVER_API_SUFFIX)) {
    throw new ApiConfigError(
      `NEXT_PUBLIC_BACKEND_API_BASE_URL is the browser/admin base and must ` +
        `end with "${BROWSER_API_SUFFIX}", not "${SERVER_API_SUFFIX}".`,
    );
  }
  if (!normalized.endsWith(BROWSER_API_SUFFIX)) {
    throw new ApiConfigError(
      `NEXT_PUBLIC_BACKEND_API_BASE_URL must end with "${BROWSER_API_SUFFIX}".`,
    );
  }
  return normalized;
}

/** Backend origin derived from the server base, via `new URL(...).origin`. */
export function getBackendOrigin(): string {
  return new URL(getServerApiBase()).origin;
}

/** True when the server API base is explicitly configured (not the fallback). */
export function isServerApiConfigured(): boolean {
  return Boolean(process.env.BACKEND_API_BASE_URL);
}

/** Backend origin derived from the browser base, via `new URL(...).origin`. */
export function getBrowserBackendOrigin(): string {
  return new URL(getBrowserApiBase()).origin;
}

/**
 * PUBLIC media origin — the host that serves public storage (`/storage/...`)
 * and public media. Public images, videos and PDF attachments resolve against
 * it.
 *
 * This is deliberately NOT the browser/admin API origin: after the CMS origin
 * isolation split the admin API lives on its own nested host, and public
 * assets must keep resolving on the public API host.
 *
 * The value is an ORIGIN (no path, no API suffix): a path would silently
 * re-host public assets and break every stored absolute media URL.
 *
 * Falls back to the inert loopback default only when the variable is unset, so
 * local development keeps working without a hardcoded production fallback.
 */
export function getPublicMediaBase(): string {
  const raw = process.env.NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL;
  if (!raw) {
    return DEFAULT_PUBLIC_MEDIA_BASE;
  }

  const normalized = normalizeUrl(raw, "NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL");
  const { origin, pathname } = new URL(normalized);
  if (pathname !== "/" && pathname !== "") {
    throw new ApiConfigError(
      "NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL must be an origin without a path " +
        "(unexpected-path).",
    );
  }
  return origin;
}

/** Public media origin, derived from `NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL`. */
export function getPublicMediaOrigin(): string {
  return new URL(getPublicMediaBase()).origin;
}

/**
 * CMS frontend origin from `CMS_FRONTEND_URL` — the credentialed `admin` host
 * that serves the CMS paths. Used for host routing and host-scoped CSP only.
 *
 * Returns null when unset or not a valid absolute http(s) URL: a
 * misconfigured CMS origin must fail closed (no CMS host is then recognised)
 * rather than fall back to the public host.
 */
export function getCmsFrontendOrigin(): string | null {
  const raw = process.env.CMS_FRONTEND_URL;
  if (!raw) return null;
  try {
    const url = toAbsoluteUrl(raw, "CMS_FRONTEND_URL");
    if (url.pathname !== "/" && url.pathname !== "") return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Frontend origin from `FRONTEND_URL` for identity, CORS, sessions, and
 * previews. NEVER used for backend API discovery. Returns null when unset
 * or not a valid absolute http(s) URL.
 *
 * Scan tooling and report metadata may call this for frontend-origin
 * reporting; they must not use it to construct backend API endpoints.
 */
export function getFrontendOrigin(): string | null {
  const raw = process.env.FRONTEND_URL;
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Resolve a media/asset path against a backend origin per the canonical
 * matrix:
 *
 * | Input shape      | Result                          |
 * | ---------------- | ------------------------------- |
 * | `http(s)://...`  | as-is (already absolute)        |
 * | `/assets/...`    | as-is (frontend-relative)       |
 * | `/storage/...`   | `${origin}/storage/...`         |
 * | `storage/...`    | `${origin}/storage/...`         |
 * | bare `foo/bar`   | `${origin}/storage/foo/bar`     |
 * | other `/...`     | as-is (pass-through)            |
 */
export function resolveMediaUrl(
  origin: string,
  path: string | null | undefined,
): string | null {
  if (!path) {
    return null;
  }

  if (/^https?:\/\//i.test(path)) {
    return path;
  }

  if (path.startsWith("/assets/")) {
    // Frontend-served asset — keep frontend-relative.
    return path;
  }

  if (path.startsWith("/storage/")) {
    return `${origin}${path}`;
  }

  if (path.startsWith("/")) {
    // Other absolute paths are passed through unchanged so we never wrongly
    // re-host a frontend route or mis-prefix a backend path.
    return path;
  }

  // `storage/...` already names the storage segment — prefix with origin only.
  if (path.startsWith("storage/")) {
    return `${origin}/${path}`;
  }

  // Bare media key → backend storage.
  return `${origin}/storage/${path}`;
}

/** Server-side media resolver using the server-derived backend origin. */
export function resolveServerMediaUrl(
  path: string | null | undefined,
): string | null {
  return resolveMediaUrl(getBackendOrigin(), path);
}

/**
 * Browser-side media resolver. Public content media resolves against the
 * PUBLIC media origin (`NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL`), NOT the CMS
 * admin API origin — a public image must never be re-hosted to the admin
 * API host.
 */
export function resolveBrowserMediaUrl(
  path: string | null | undefined,
): string | null {
  return resolveMediaUrl(getPublicMediaOrigin(), path);
}

/**
 * The explicit validation-CI fixture gate. Server CMS reads are bypassed (and
 * inert fixture payloads returned) ONLY when all three conditions hold:
 *
 *   1. `NEXT_PHASE=phase-production-build` (Next is in the build phase)
 *   2. `CI=true` (signals CI context, not a production deploy)
 *   3. `CI_ALLOW_EMPTY_CMS_PRERENDER=1`
 *
 * `NEXT_PHASE` alone never authorizes empty CMS data (plan invariant #1).
 * Every partial combination must fail closed — i.e. perform a real signed read.
 * For local builds, prefix with: CI=true CI_ALLOW_EMPTY_CMS_PRERENDER=1 bun run build
 */
export function shouldEmitValidationFixture(): boolean {
  return (
    process.env.NEXT_PHASE === "phase-production-build" &&
    process.env.CI === "true" &&
    process.env.CI_ALLOW_EMPTY_CMS_PRERENDER === "1"
  );
}
