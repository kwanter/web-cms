import { getBrowserApiBase, getBrowserBackendOrigin } from "@/lib/api-config";

import type { AdminErrorResponse } from "@/lib/cms-admin-types";

const SHOULD_LOG_ERRORS = process.env.NODE_ENV !== "production";

export const ADMIN_REQUEST_TIMEOUT_MS = 30_000;
export const ADMIN_FORM_TIMEOUT_MS = 120_000;

// ── Global 401 handling ─────────────────────────────────────
//
// AuthProvider registers a callback here; adminRequest/adminFormRequest
// invoke it on 401 so a mid-session expiry clears stale auth state and
// redirects to login instead of leaving the UI stuck.

export type UnauthorizedHandler = () => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

function notifyUnauthorized(path: string): void {
  // Auth endpoints (login attempt, mount-time session check) must not
  // trigger the logout/redirect loop.
  if (path.startsWith("auth/")) return;
  unauthorizedHandler?.();
}

// ── Fetch with timeout + one retry on network errors ────────
//
// A timeout abort surfaces as AbortError and is never retried. A plain
// network failure (fetch rejection before any HTTP response) gets one
// retry; the timeout budget governs both attempts combined.
async function fetchWithTimeoutAndRetry(
  url: URL,
  init: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener("abort", onExternalAbort);
  // Retry only idempotent methods — replaying POST/PUT/DELETE on a transient
  // network failure risks duplicate mutations. Default fetch method is GET.
  const method = (init.method ?? "GET").toUpperCase();
  const retryAllowed =
    method === "GET" || method === "HEAD" || method === "OPTIONS";
  try {
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } catch (error) {
      // Timeout/cancellation aborts surface via the signal — never retried.
      // Plain network failures get one retry ONLY for idempotent methods;
      // the timeout budget governs both attempts combined.
      if (controller.signal.aborted || !retryAllowed) throw error;
      return await fetch(url, { ...init, signal: controller.signal });
    }
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener("abort", onExternalAbort);
  }
}

async function throwAdminApiError(response: Response, path: string): Promise<never> {
  let errorData: AdminErrorResponse | null = null;
  try {
    errorData = await response.json();
  } catch {
    // non-JSON error body
  }

  if (response.status === 401) {
    notifyUnauthorized(path);
  }

  if (response.status === 419) {
    // CSRF mismatch: the cached bootstrap is stale. Drop it so the next write
    // bootstraps a fresh token instead of failing every write from now on.
    csrfPromise = null;
  }

  // Only log unexpected server errors (5xx) or unexpected client errors (4xx except common auth/status codes)
  // 401 = not authenticated, 403 = forbidden, 419 = CSRF mismatch, 422 = validation error
  const isUnexpectedError = response.status >= 500 ||
    (response.status >= 400 && ![401, 403, 419, 422].includes(response.status));
  if (SHOULD_LOG_ERRORS && isUnexpectedError) {
    console.error("Admin API error", {
      path,
      status: response.status,
      errorData,
    });
  }

  // Log 422 validation errors for debugging (helpful during development)
  if (SHOULD_LOG_ERRORS && response.status === 422 && errorData) {
    console.warn("Admin API validation error", {
      path,
      errorData,
    });
  }

  if (response.status === 422 && errorData?.errors) {
    throw new ValidationError(errorData.errors);
  }

  throw new AdminApiError(response.status, errorData);
}

// Browser/admin API base resolved once through the canonical URL contract.
// NEXT_PUBLIC_* values are embedded at build time, so module-load resolution
// is correct for the browser bundle.
//
// Exported for sibling modules (uploads/media build URLs from it) but NOT
// re-exported by the barrel — it was module-private in the original file.
export const ADMIN_API_BASE = getBrowserApiBase();

export function resolveBackendBaseUrl(): string {
  return getBrowserBackendOrigin();
}

// ── CSRF ────────────────────────────────────────────────────

export let csrfPromise: Promise<void> | null = null;

/**
 * Cookie presence check without the warning `getCsrfTokenFromCookie()` logs on
 * every miss. On the server we cannot tell, so the cache is kept.
 */
function hasXsrfCookie(): boolean {
  if (typeof document === "undefined") return true;
  return /(?:^|;\s*)XSRF-TOKEN=/.test(document.cookie);
}

export async function ensureCsrfToken(): Promise<void> {
  if (csrfPromise) {
    // A cached bootstrap whose cookie is gone (expired, cleared by the browser,
    // or rotated by another tab) is useless: every write would answer 419.
    // Refetch instead of reusing it.
    if (hasXsrfCookie()) return csrfPromise;
    csrfPromise = null;
  }

  const promise = fetch(`${resolveBackendBaseUrl()}/sanctum/csrf-cookie`, {
    method: "GET",
    credentials: "include",
    headers: { Accept: "application/json" },
  }).then(async (response) => {
    // Note: In browser, we can't access Set-Cookie headers directly
    // The cookie will be set automatically by the browser
    // We verify by checking document.cookie after this call
    return undefined;
  });

  // A rejected bootstrap must not poison every later call — reset so the
  // next request retries the cookie fetch instead of awaiting the dead
  // promise forever. Callers still see the original rejection.
  promise.catch(() => {
    csrfPromise = null;
  });

  csrfPromise = promise;
  return csrfPromise;
}

export function getCsrfTokenFromCookie(): string | null {
  if (typeof document === "undefined") return null;

  const match = document.cookie.match(/XSRF-TOKEN=([^;]+)/);
  if (!match) {
    if (SHOULD_LOG_ERRORS) {
      console.warn("[CSRF] XSRF-TOKEN cookie not found");
    }
    return null;
  }
  return decodeURIComponent(match[1]);
}

// ── Error types ─────────────────────────────────────────────

export class AdminApiError extends Error {
  constructor(
    public status: number,
    public data: AdminErrorResponse | null,
  ) {
    super(data?.message ?? `API error ${status}`);
    this.name = "AdminApiError";
  }
}

export class ValidationError extends AdminApiError {
  constructor(
    public fieldErrors: Record<string, string[]>,
  ) {
    super(422, { message: "Validation error", errors: fieldErrors });
    this.name = "ValidationError";
  }
}

// ── Core request ────────────────────────────────────────────

export async function adminRequest<T>(
  path: string,
  options?: {
    method?: string;
    body?: unknown;
    searchParams?: Record<string, string | number | undefined>;
    headers?: Record<string, string>;
    timeoutMs?: number;
    signal?: AbortSignal;
  },
): Promise<T> {
  const baseUrl = ADMIN_API_BASE.endsWith("/")
    ? ADMIN_API_BASE
    : `${ADMIN_API_BASE}/`;
  const url = new URL(path.replace(/^\//, ""), baseUrl);

  Object.entries(options?.searchParams ?? {}).forEach(([key, value]) => {
    if (value !== undefined && value !== "") {
      url.searchParams.set(key, String(value));
    }
  });

  const method = options?.method ?? "GET";

  // For state-changing requests, ensure CSRF token is present
  let csrfHeaders: Record<string, string> = {};
  if (method !== "GET" && method !== "HEAD") {
    await ensureCsrfToken();
    const csrfToken = getCsrfTokenFromCookie();
    if (csrfToken) {
      csrfHeaders = { "X-XSRF-TOKEN": csrfToken };
    }
  }

  let response: Response;
  try {
    response = await fetchWithTimeoutAndRetry(
      url,
      {
        method,
        credentials: "include",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          ...csrfHeaders,
          ...options?.headers,
        },
        body: options?.body ? JSON.stringify(options.body) : undefined,
      },
      options?.timeoutMs ?? ADMIN_REQUEST_TIMEOUT_MS,
      options?.signal,
    );
  } catch (error) {
    // Network errors during login/auth check are expected — don't spam console
    if (SHOULD_LOG_ERRORS && path !== "auth/login" && path !== "auth/user") {
      console.error("Admin API fetch failed", { path, error });
    }
    throw error;
  }

  if (!response.ok) {
    await throwAdminApiError(response, path);
  }

  // 204 No Content — nothing to parse
  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

// ── Blob (download) request ─────────────────────────────────
//
// Mirrors adminRequest() for endpoints that return a file (ZIP, PDF) instead
// of JSON: CSRF preflight on writes, timeout + idempotent retry, 401
// interceptor, AdminApiError on failure. Blob → anchor handling stays at the
// call site.
export async function adminBlobRequest(
  path: string,
  options?: {
    method?: string;
    body?: unknown;
    timeoutMs?: number;
  },
): Promise<Blob> {
  const baseUrl = ADMIN_API_BASE.endsWith("/")
    ? ADMIN_API_BASE
    : `${ADMIN_API_BASE}/`;
  const url = new URL(path.replace(/^\//, ""), baseUrl);

  const method = options?.method ?? "GET";

  let csrfHeaders: Record<string, string> = {};
  if (method !== "GET" && method !== "HEAD") {
    await ensureCsrfToken();
    const csrfToken = getCsrfTokenFromCookie();
    if (csrfToken) {
      csrfHeaders = { "X-XSRF-TOKEN": csrfToken };
    }
  }

  let response: Response;
  try {
    response = await fetchWithTimeoutAndRetry(
      url,
      {
        method,
        credentials: "include",
        headers: {
          Accept: "application/octet-stream",
          ...(options?.body
            ? { "Content-Type": "application/json" }
            : {}),
          ...csrfHeaders,
        },
        body: options?.body ? JSON.stringify(options.body) : undefined,
      },
      options?.timeoutMs ?? ADMIN_REQUEST_TIMEOUT_MS,
    );
  } catch (error) {
    if (SHOULD_LOG_ERRORS) {
      console.error("Admin API blob fetch failed", { path, error });
    }
    throw error;
  }

  if (!response.ok) {
    await throwAdminApiError(response, path);
  }

  return response.blob();
}

// ── Raw bytes request ───────────────────────────────────────
//
// Same transport contract as adminBlobRequest (credentials, timeout, retry,
// 401 interceptor, AdminApiError), but returns bytes. The editor PDF chip hands
// data straight to pdf.js, so it must not depend on Blob.arrayBuffer() and must
// not round-trip through an object URL (CSP connect-src never allows blob:).
export async function adminBytesRequest(
  path: string,
  options?: {
    timeoutMs?: number;
  },
): Promise<Uint8Array> {
  const baseUrl = ADMIN_API_BASE.endsWith("/")
    ? ADMIN_API_BASE
    : `${ADMIN_API_BASE}/`;
  const url = new URL(path.replace(/^\//, ""), baseUrl);

  let response: Response;
  try {
    response = await fetchWithTimeoutAndRetry(
      url,
      {
        method: "GET",
        credentials: "include",
        headers: { Accept: "application/octet-stream" },
      },
      options?.timeoutMs ?? ADMIN_REQUEST_TIMEOUT_MS,
    );
  } catch (error) {
    if (SHOULD_LOG_ERRORS) {
      console.error("Admin API bytes fetch failed", { path, error });
    }
    throw error;
  }

  if (!response.ok) {
    await throwAdminApiError(response, path);
  }

  return new Uint8Array(await readBodyWithTimeout(response, options?.timeoutMs ?? ADMIN_REQUEST_TIMEOUT_MS));
}

/**
 * The fetch-level abort timer ends when response headers arrive, so a stalled
 * body would otherwise leave the caller pending forever. Race the body read
 * against the same deadline and cancel the stream on timeout.
 */
async function readBodyWithTimeout(response: Response, timeoutMs: number): Promise<ArrayBuffer> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      response.arrayBuffer(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          void response.body?.cancel().catch(() => undefined);
          reject(new Error("Admin API bytes body read timed out"));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

// ── Multipart / FormData request ────────────────────────────
//
// For endpoints that upload files, call this instead of constructing a raw
// `fetch()` with manual CSRF + URL composition. It mirrors `adminRequest()`
// for the JSON path: auto-refreshes the XSRF cookie, applies it as a header,
// and routes through the same `ADMIN_API_BASE`. For Laravel's
// method-spoofing pattern (PUT/PATCH/DELETE over multipart), pass
// `method: "PUT" | "PATCH" | "DELETE"` and we transparently POST with
// `_method` set — matching the rest of the editor code.
export async function adminFormRequest<T>(
  path: string,
  options: {
    method?: "POST" | "PUT" | "PATCH" | "DELETE";
    formData: FormData;
    searchParams?: Record<string, string | number | undefined>;
    headers?: Record<string, string>;
    timeoutMs?: number;
  },
): Promise<T> {
  const baseUrl = ADMIN_API_BASE.endsWith("/")
    ? ADMIN_API_BASE
    : `${ADMIN_API_BASE}/`;
  const url = new URL(path.replace(/^\//, ""), baseUrl);

  Object.entries(options.searchParams ?? {}).forEach(([key, value]) => {
    if (value !== undefined && value !== "") {
      url.searchParams.set(key, String(value));
    }
  });

  await ensureCsrfToken();
  const csrfToken = getCsrfTokenFromCookie();
  const csrfHeaders: Record<string, string> = csrfToken
    ? { "X-XSRF-TOKEN": csrfToken }
    : {};

  const method = options.method ?? "POST";
  // Laravel method spoofing: real PUT/PATCH/DELETE → POST + _method
  if (method !== "POST") {
    options.formData.append("_method", method);
  }

  let response: Response;
  try {
    response = await fetchWithTimeoutAndRetry(
      url,
      {
        method: "POST",
        credentials: "include",
        headers: {
          Accept: "application/json",
          ...csrfHeaders,
          ...options.headers,
        },
        body: options.formData,
      },
      options.timeoutMs ?? ADMIN_FORM_TIMEOUT_MS,
    );
  } catch (error) {
    if (SHOULD_LOG_ERRORS) {
      console.error("Admin API multipart fetch failed", { path, error });
    }
    throw error;
  }

  if (!response.ok) {
    await throwAdminApiError(response, path);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

// ── Asset URL helper ────────────────────────────────────────

export function resolveAdminAssetUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://")) {
    return path;
  }
  if (path.startsWith("/")) {
    return `${resolveBackendBaseUrl()}${path}`;
  }
  // For admin assets, storage is served from /storage/, not /api/v1/public/storage/
  return `${resolveBackendBaseUrl()}/storage/${path.replace(/^\/+/, "")}`;
}

// ── Logout ──────────────────────────────────────────────────
//
// Co-located in the core/transport module (rather than auth.ts) because it
// reassigns the `csrfPromise` mutable binding, and re-exported `let` bindings
// are read-only from sibling modules.
export async function logout(): Promise<void> {
  // adminRequest handles CSRF token automatically for POST requests
  await adminRequest<{ message: string }>("auth/logout", { method: "POST" });
  csrfPromise = null;
}
