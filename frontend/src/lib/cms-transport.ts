/**
 * Server-only signed CMS transport.
 *
 * Why this exists: the previous implementation signed with `signRequest()` and
 * issued the request through Next's extended global `fetch`, passing
 * `next.revalidate`. Because HMAC timestamps/signatures vary per request and
 * Next includes request headers in fetch-cache keys, signed reads produced
 * unstable cache keys. This module bypasses Next's fetch cache entirely by
 * driving Node's `http`/`https` primitives directly, so signed requests create
 * NO Next Data Cache / fetch-cache entries. Persistence is owned by the
 * Full Route Cache only. See the public-cms-isr tech plan, "Signed transport
 * boundary".
 *
 * Supports two credential protocols:
 *
 *   legacy runtime (no X-API-Key-Id):
 *     timestamp.METHOD./api/v1/public/{path}.sha256(body)
 *     path-only, ±300s window, BACKEND_API_SHARED_SECRET
 *
 *   build-v1 (X-API-Key-Id: build-v1):
 *     timestamp.build-v1.METHOD./api/v1/public/{path}.canonicalQuery.sha256(body)
 *     query integrity-bound, -120/+30s window, BACKEND_API_BUILD_SHARED_SECRET
 *     GET-only (transport refuses to sign non-GET with build credential)
 *
 * Explicitly server-only: importing this module from a Client Component fails
 * at build time. HMAC secret lookup and Node http/https stay out of browser
 * chunks.
 */

import "server-only";

import { createHash, createHmac } from "node:crypto";
import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import { isIP, type LookupFunction } from "node:net";

import { ApiConfigError, getServerApiBase } from "@/lib/api-config";
import {
  canonicalizeQuery,
  MalformedQueryError,
} from "@/lib/canonical-query";

// Module-level default observer. Set once at import time when BUILD_LEDGER_PATH
// env is present (build:release path). Falls back per-call if options.onAttempt absent.
let defaultObserver: SignedAttemptObserver | null = null;

export function setDefaultAttemptObserver(obs: SignedAttemptObserver | null): void {
  defaultObserver = obs;
}

export function getDefaultAttemptObserver(): SignedAttemptObserver | null {
  return defaultObserver;
}

/** Legacy runtime timestamp skew tolerated by the backend (±300s). */
export const RUNTIME_TIMESTAMP_WINDOW_SECONDS = 300;
/** build-v1 accepts timestamps from 120s past through 30s future. */
export const BUILD_V1_PAST_SECONDS = 120;
export const BUILD_V1_FUTURE_SECONDS = 30;
export const BUILD_V1_KEY_ID = "build-v1";

/**
 * Wall-clock limit for one physical attempt. Healthy signed reads measured
 * 0.8-2.8s in production (2026-12-10); 8s tolerates a slow-but-alive backend
 * and leaves 12_000 - 8_000 - 250 = 3.75s for a second attempt.
 */
const DEFAULT_TIMEOUT_MS = 8_000;
const DEFAULT_MAX_ATTEMPTS = 3;
/** Hard cap on a single response body. CMS payloads are small JSON. */
const DEFAULT_MAX_RESPONSE_BYTES = 2_000_000;
/** Retry backoff base delays (ms) before attempts 2, 3, ... */
const RETRY_BASE_DELAYS_MS = [250, 1_000];
/** Retry-After is honored but never exceeds this cap. */
const RETRY_AFTER_CAP_MS = 2_000;
/**
 * Maximum total elapsed time for one logical request across all attempts and
 * backoff, measured with monotonic `performance.now()` (not wall clock).
 * Plan limit: 12 seconds.
 */
export const LOGICAL_REQUEST_BUDGET_MS = 12_000;

// ── Sanitized error taxonomy ─────────────────────────────────────────────
//
// Every error is sanitized: it carries method, path, and status category only.
// It NEVER includes the response body, the shared secret, or the full URL with
// query. Secrets stay out of error messages, logs, and test snapshots.

/** Base class for all transport-level CMS request failures. */
export abstract class CmsRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CmsRequestError";
  }
}

/** 401 — HMAC credential missing or mismatched (kind-aware remediation). */
export class ApiAuthError extends CmsRequestError {
  readonly credentialKind: ApiCredentialKind;

  constructor(
    method: string,
    signedPath: string,
    credentialKind: ApiCredentialKind = "runtime",
  ) {
    const remediation =
      credentialKind === "build-v1"
        ? "Check BACKEND_API_BUILD_SHARED_SECRET and BACKEND_API_KEY_ID=build-v1 against the backend API_BUILD_SHARED_SECRET."
        : "Check BACKEND_API_SHARED_SECRET against the backend API_SHARED_SECRET (runtime credential).";
    super(
      `API authentication failed (401) for ${method} ${signedPath} using ${credentialKind} credential. ` +
        remediation,
    );
    this.name = "ApiAuthError";
    this.credentialKind = credentialKind;
  }
}

/** 429 — backend throttling. Retryable; honors Retry-After. */
export class ApiThrottledError extends CmsRequestError {
  readonly retryAfterMs: number | null;
  constructor(method: string, signedPath: string, retryAfterMs: number | null) {
    super(`CMS request throttled (429) for ${method} ${signedPath}.`);
    this.name = "ApiThrottledError";
    this.retryAfterMs = retryAfterMs;
  }
}

/** 5xx — backend/server failure. Retryable when 502/503/504. */
export class ApiServerError extends CmsRequestError {
  readonly status: number;
  readonly retryAfterMs: number | null;
  constructor(
    method: string,
    signedPath: string,
    status: number,
    retryAfterMs: number | null,
  ) {
    super(`Backend returned ${status} for ${method} ${signedPath}.`);
    this.name = "ApiServerError";
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

/** Required endpoint returned 404 — contract or deployment failure. */
export class ApiContractError extends CmsRequestError {
  readonly status: number;
  constructor(method: string, signedPath: string, status: number) {
    super(
      `Required CMS endpoint ${method} ${signedPath} returned ${status}; ` +
        `contract or deployment failure.`,
    );
    this.name = "ApiContractError";
    this.status = status;
  }
}

/** Other non-2xx status not covered by a more specific class. */
export class ApiRequestError extends CmsRequestError {
  readonly status: number;
  constructor(method: string, signedPath: string, status: number) {
    super(`CMS request failed for ${method} ${signedPath}: status ${status}.`);
    this.name = "ApiRequestError";
    this.status = status;
  }
}

/** Connection, timeout, or oversize response failure. Retryable. */
export class ApiTransportError extends CmsRequestError {
  constructor(message: string, readonly code?: string) {
    super(message);
    this.name = "ApiTransportError";
  }
}

/** Content-type mismatch or malformed JSON. Not retryable. */
export class ApiPayloadError extends CmsRequestError {
  constructor(message: string) {
    super(message);
    this.name = "ApiPayloadError";
  }
}

// ── Configuration ────────────────────────────────────────────────────────

export type ApiCredentialKind = "runtime" | "build-v1";

const HEX_64 = /^[0-9a-fA-F]{64}$/;

function isValidHexSecret(value: string | undefined): value is string {
  return typeof value === "string" && HEX_64.test(value);
}

/**
 * Canonical server credential selector from BACKEND_API_KEY_ID.
 *
 * - absent / empty / `runtime` → legacy runtime credential
 * - `build-v1` → query-bound build credential
 * - any other value → fail closed before network I/O
 *
 * Protected release builds set BACKEND_API_KEY_ID=build-v1 so ordinary CMS
 * reads actually send X-API-Key-Id: build-v1. The deployed Node runtime leaves
 * the selector unset (or `runtime`).
 */
export function resolveCredentialKindFromEnv(): ApiCredentialKind {
  const raw = process.env.BACKEND_API_KEY_ID;
  if (raw == null || raw.trim() === "" || raw.trim() === "runtime") {
    return "runtime";
  }
  if (raw.trim() === BUILD_V1_KEY_ID) {
    return "build-v1";
  }
  throw new ApiConfigError(
    `BACKEND_API_KEY_ID must be absent, "runtime", or "build-v1".`,
  );
}

/**
 * Select the credential used for signing.
 *
 * - `runtime` (default): BACKEND_API_SHARED_SECRET, legacy canonical string.
 * - `build-v1`: BACKEND_API_BUILD_SHARED_SECRET, query-bound canonical string.
 *   Used only by release/build clients — never by the deployed Node runtime.
 *
 * build-v1 always requires an exact 64-hex secret (even outside production).
 * Production also requires the runtime secret to be 64-hex and distinct from
 * the build secret. Non-production may use short runtime fixtures only.
 */
export function resolveCredential(kind?: ApiCredentialKind): {
  kind: ApiCredentialKind;
  secret: string;
  keyId: string | null;
} {
  const selected = kind ?? resolveCredentialKindFromEnv();

  if (selected === "build-v1") {
    const secret = process.env.BACKEND_API_BUILD_SHARED_SECRET;
    if (!secret) {
      throw new ApiConfigError(
        "BACKEND_API_BUILD_SHARED_SECRET is not configured. Add the distinct build credential for release signing.",
      );
    }
    // Always require exact 64-hex for build-v1, even outside production.
    if (!isValidHexSecret(secret)) {
      throw new ApiConfigError(
        "BACKEND_API_BUILD_SHARED_SECRET must be exactly 64 hexadecimal characters.",
      );
    }
    const runtime = process.env.BACKEND_API_SHARED_SECRET;
    if (runtime && secret.toLowerCase() === runtime.toLowerCase()) {
      throw new ApiConfigError(
        "BACKEND_API_BUILD_SHARED_SECRET must differ from BACKEND_API_SHARED_SECRET.",
      );
    }
    return { kind: selected, secret, keyId: BUILD_V1_KEY_ID };
  }

  const secret = process.env.BACKEND_API_SHARED_SECRET;
  if (!secret) {
    throw new ApiConfigError(
      "BACKEND_API_SHARED_SECRET is not configured. Add the runtime HMAC credential to the server environment.",
    );
  }
  if (process.env.NODE_ENV === "production" && !isValidHexSecret(secret)) {
    throw new ApiConfigError(
      "BACKEND_API_SHARED_SECRET must be exactly 64 hexadecimal characters.",
    );
  }
  return { kind: "runtime", secret, keyId: null };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryable(error: unknown): boolean {
  return (
    error instanceof ApiTransportError ||
    error instanceof ApiThrottledError ||
    (error instanceof ApiServerError && error.status >= 502 && error.status <= 504)
  );
}

// ── Signing (legacy runtime canonical string) ────────────────────────────

/**
 * Build the legacy runtime canonical signature string:
 *     `timestamp.METHOD./api/v1/public/{path}.canonicalQuery.sha256(body)`
 *
 * The query segment is empty when the request has no query string. The
 * backend accepts this bound form in `dual`/`on` mode and only accepts the
 * historical unbound form while API_LEGACY_QUERY_BINDING is `off`/`dual`.
 */
export function buildRuntimeCanonicalString(
  timestamp: string,
  method: string,
  signedPath: string,
  canonicalQuery: string,
  bodyHash: string,
): string {
  return [
    timestamp,
    method.toUpperCase(),
    signedPath,
    canonicalQuery,
    bodyHash,
  ].join(".");
}

/**
 * Build the build-v1 canonical signature string:
 *     `timestamp.build-v1.METHOD./api/v1/public/{path}.canonicalQuery.sha256(body)`
 */
export function buildBuildV1CanonicalString(
  timestamp: string,
  method: string,
  signedPath: string,
  canonicalQuery: string,
  bodyHash: string,
): string {
  return [
    timestamp,
    BUILD_V1_KEY_ID,
    method.toUpperCase(),
    signedPath,
    canonicalQuery,
    bodyHash,
  ].join(".");
}

/** SHA-256 hex of a request body (empty body hashes the empty string). */
export function hashBody(body: string): string {
  return createHash("sha256").update(body).digest("hex");
}

/** Derive the signed path from the configured server base and resource path. */
function buildSignedPath(resourcePath: string): string {
  const base = new URL(getServerApiBase());
  const basePathname = base.pathname.replace(/\/+$/, "");
  const normalizedResource = resourcePath.replace(/^\/+/, "");
  return `${basePathname}/${normalizedResource}`;
}

/**
 * Build a raw query string from a record.
 * - `undefined` / `null` mean absent and are skipped.
 * - Explicit empty string is preserved as `key=` (typed empty value).
 * Multi-value keys need `rawQuery` for duplicate preservation.
 */
export function rawQueryFromRecord(
  query?: Record<string, string | number | undefined | null>,
): string {
  if (!query) return "";
  const parts: string[] = [];
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue;
    // Explicit empty string is a present empty value → key=
    parts.push(
      `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`,
    );
  }
  return parts.join("&");
}

interface SignatureParts {
  timestamp: string;
  signature: string;
  keyId: string | null;
  headers: Record<string, string>;
}

/**
 * Produce a fresh timestamp + signature for one attempt. Regenerated per retry.
 * build-v1 integrity-binds the canonical query; legacy binds it too and the
 * backend accepts the unbound form only while API_LEGACY_QUERY_BINDING is
 * `off` or `dual`.
 */
export function signAttempt(options: {
  secret: string;
  kind: ApiCredentialKind;
  method: string;
  signedPath: string;
  body: string;
  rawQuery?: string;
  nowSeconds: number;
}): SignatureParts {
  const timestamp = Math.floor(options.nowSeconds).toString();
  const bodyHash = hashBody(options.body);
  const method = options.method.toUpperCase();

  let canonical: string;
  if (options.kind === "build-v1") {
    if (method !== "GET") {
      throw new ApiConfigError(
        "build-v1 credential can only sign GET requests.",
      );
    }
    let canonicalQuery = "";
    try {
      canonicalQuery = canonicalizeQuery(options.rawQuery ?? "");
    } catch (err) {
      if (err instanceof MalformedQueryError) {
        throw new ApiConfigError("Malformed query string for build-v1 signature.");
      }
      throw err;
    }
    canonical = buildBuildV1CanonicalString(
      timestamp,
      method,
      options.signedPath,
      canonicalQuery,
      bodyHash,
    );
  } else {
    let canonicalQuery = "";
    try {
      canonicalQuery = canonicalizeQuery(options.rawQuery ?? "");
    } catch (err) {
      if (err instanceof MalformedQueryError) {
        throw new ApiConfigError("Malformed query string for runtime signature.");
      }
      throw err;
    }
    canonical = buildRuntimeCanonicalString(
      timestamp,
      method,
      options.signedPath,
      canonicalQuery,
      bodyHash,
    );
  }

  const signature = createHmac("sha256", options.secret)
    .update(canonical)
    .digest("hex");

  const keyId = options.kind === "build-v1" ? BUILD_V1_KEY_ID : null;
  const headers: Record<string, string> = {
    "X-API-Timestamp": timestamp,
    "X-API-Signature": signature,
  };
  if (keyId) {
    headers["X-API-Key-Id"] = keyId;
  }

  return { timestamp, signature, keyId, headers };
}

// ── Low-level Node request ───────────────────────────────────────────────

interface RawResponse {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
}

/**
 * DNS bypass for the API host. When BACKEND_API_RESOLVE holds an IP literal,
 * lookups of the API hostname resolve to it instead of the host's resolver,
 * which on shared hosting can stop answering while the site itself is fine.
 * The Host header and TLS SNI stay the hostname, so the backend sees the same
 * request as before.
 * shortcut: one pinned IP per host, unset BACKEND_API_RESOLVE once the host's DNS is trustworthy.
 */
function pinnedLookup(apiHostname: string): LookupFunction | undefined {
  const pinned = (process.env.BACKEND_API_RESOLVE ?? "").trim();
  if (!pinned) {
    return undefined;
  }
  if (isIP(pinned) === 0) {
    throw new ApiTransportError("BACKEND_API_RESOLVE must be an IP literal.");
  }
  return (hostname, options, callback) =>
    dns.lookup(hostname === apiHostname ? pinned : hostname, options, callback);
}

function nodeRequest(
  url: URL,
  method: string,
  headers: Record<string, string>,
  body: string,
  timeoutMs: number,
  maxBytes: number,
  signedPath: string,
): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === "https:" ? https.request : http.request;
    let settled = false;
    let received = 0;
    // Wall-clock timer covers the full attempt (connect + headers + body),
    // including slow/trickling responses that would reset a socket idle
    // timeout. Cleared on every completion and error path.
    let wallClockTimer: ReturnType<typeof setTimeout> | null = null;

    const clearWallClock = () => {
      if (wallClockTimer !== null) {
        clearTimeout(wallClockTimer);
        wallClockTimer = null;
      }
    };

    const fail = (err: ApiTransportError) => {
      if (settled) return;
      settled = true;
      clearWallClock();
      req.destroy();
      reject(err);
    };
    const done = (res: RawResponse) => {
      if (settled) return;
      settled = true;
      clearWallClock();
      resolve(res);
    };

    const req = transport(url, { method, headers, lookup: pinnedLookup(url.hostname) }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => {
        if (settled) return;
        received += chunk.length;
        if (received > maxBytes) {
          fail(
            new ApiTransportError(
              `Response exceeded ${maxBytes}-byte limit for ${method} ${signedPath}.`,
            ),
          );
          return;
        }
        chunks.push(chunk);
      });
      res.on("end", () => {
        if (settled) return;
        done({
          status: res.statusCode ?? 0,
          headers: res.headers,
          body: Buffer.concat(chunks),
        });
      });
      res.on("error", (err: NodeJS.ErrnoException) => {
        fail(
          new ApiTransportError(
            `Network response error for ${method} ${signedPath}: ${describeNodeError(err)}`,
            err.code,
          ),
        );
      });
    });

    req.on("error", (err: NodeJS.ErrnoException) => {
      fail(
        new ApiTransportError(
          `Network request error for ${method} ${signedPath}: ${describeNodeError(err)}`,
          err.code,
        ),
      );
    });

    wallClockTimer = setTimeout(() => {
      fail(
        new ApiTransportError(
          `Request timed out after ${timeoutMs}ms for ${method} ${signedPath}.`,
          "ETIMEDOUT",
        ),
      );
    }, timeoutMs);
    // Do not keep the event loop alive solely for this timer.
    if (typeof wallClockTimer === "object" && wallClockTimer !== null && "unref" in wallClockTimer) {
      (wallClockTimer as NodeJS.Timeout).unref();
    }

    if (body) {
      req.write(body);
    }
    req.end();
  });
}

function describeNodeError(err: NodeJS.ErrnoException): string {
  // Surface only the stable code/message — never any secret-bearing context.
  return err.code ? `${err.code} (${err.message})` : err.message;
}

function parseRetryAfterMs(
  headers: http.IncomingHttpHeaders,
): number | null {
  const raw = headers["retry-after"];
  if (!raw || Array.isArray(raw)) return null;
  const seconds = Number(raw);
  if (Number.isFinite(seconds)) {
    return Math.min(Math.max(seconds * 1000, 0), RETRY_AFTER_CAP_MS);
  }
  // HTTP-date form (rare for this API). Best-effort; ignore on parse failure.
  const asDate = Date.parse(raw);
  if (Number.isFinite(asDate)) {
    return Math.min(Math.max(asDate - Date.now(), 0), RETRY_AFTER_CAP_MS);
  }
  return null;
}

// ── Public transport API ─────────────────────────────────────────────────

/**
 * Non-secret metadata observed for every physical signed attempt.
 * Consumed by T04 cross-worker release budgets. Never includes secrets,
 * response bodies, or raw authorization header values.
 */
export type SignedAttemptObservation = {
  attempt: number;
  method: string;
  path: string;
  credentialKind: ApiCredentialKind;
  /** Unix-second timestamp that was signed for this attempt. */
  timestamp: string;
  /** Hex signature for this attempt (not a secret; safe for ledger correlation). */
  signatureFingerprint: string;
  status: "success" | "error";
  statusCode?: number;
  errorName?: string;
  elapsedMs: number;
};

export type SignedAttemptObserver = (
  observation: SignedAttemptObservation,
) => void | Promise<void>;

export interface SignedCmsRequestOptions {
  /** Resource path under /api/v1/public, e.g. "navigation" or "posts/slug". */
  path: string;
  method?: "GET" | "POST";
  /** Query params. Included in the URL; integrity-bound only for build-v1. */
  query?: Record<string, string | number | undefined | null>;
  /**
   * Raw query string override (no leading ?). When set, used for both the
   * request URL and build-v1 canonicalization so duplicates can be preserved.
   */
  rawQuery?: string;
  /** Request body for POST. Signed via sha256. */
  body?: string;
  /**
   * Credential protocol. Defaults to env selector (BACKEND_API_KEY_ID).
   * Release clients set BACKEND_API_KEY_ID=build-v1 or pass `build-v1` here.
   */
  credential?: ApiCredentialKind;
  /**
   * When true, a 404 is treated as a missing user-addressed resource and the
   * call resolves to null (callers invoke notFound()). When false (default),
   * a 404 is a required-endpoint contract failure and throws ApiContractError.
   */
  allowUserResource404?: boolean;
  /** Per-attempt socket timeout. */
  timeoutMs?: number;
  /** Max response body size in bytes. */
  maxResponseBytes?: number;
  /** Only the cache headers from the successful response, never cookies or credentials. */
  onCacheInfo?: (status: string, age: string | undefined) => void;
  /**
   * Optional attempt observer for T04 release request ledgers.
   * Invoked once per physical attempt with non-secret metadata only.
   * Observer failure fails closed (propagates) so budgets cannot be silently bypassed.
   */
  onAttempt?: SignedAttemptObserver;
  /**
   * Extra request headers (e.g. forwarded visitor identity). These are NOT part
   * of the HMAC string-to-sign; signature headers always take precedence.
   */
  headers?: Record<string, string>;
  /** Internal: 1-based attempt index when called from the retry loop. */
  _attempt?: number;
}

/**
 * Perform a single signed CMS request over Node http/https. Throws a sanitized
 * CmsRequestError subclass on any failure.
 *
 * Overloads encode the required-vs-user-resource contract in the return type:
 * a caller that opts into `allowUserResource404` may receive null (for
 * notFound); a required read always resolves to `T` because the transport
 * throws rather than returns null on any failure.
 */
export async function signedCmsRequest<T>(
  options: SignedCmsRequestOptions & { allowUserResource404: true },
): Promise<T | null>;
export async function signedCmsRequest<T>(
  options: SignedCmsRequestOptions,
): Promise<T>;
export async function signedCmsRequest<T>(
  options: SignedCmsRequestOptions,
): Promise<T | null> {
  const method = (options.method ?? "GET").toUpperCase();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = options.maxResponseBytes ?? DEFAULT_MAX_RESPONSE_BYTES;
  const allowUser404 = options.allowUserResource404 === true;
  const body = options.body ?? "";
  const attempt = options._attempt ?? 1;
  const credential = resolveCredential(options.credential);
  const attemptStarted = performance.now();

  const base = new URL(getServerApiBase());
  const signedPath = buildSignedPath(options.path);

  const rawQuery =
    options.rawQuery ??
    rawQueryFromRecord(options.query);

  const url = new URL(`${base.origin}${signedPath}`);
  if (rawQuery) {
    url.search = rawQuery.startsWith("?") ? rawQuery : `?${rawQuery}`;
  }

  const signed = signAttempt({
    secret: credential.secret,
    kind: credential.kind,
    method,
    signedPath,
    body,
    rawQuery,
    nowSeconds: Date.now() / 1000,
  });

  const headers: Record<string, string> = {
    Accept: "application/json",
    ...options.headers,
    ...signed.headers,
  };
  if (method === "POST") {
    headers["Content-Type"] = "application/json";
  }

  const observe = async (
    status: SignedAttemptObservation["status"],
    extra?: Partial<SignedAttemptObservation>,
  ) => {
    const activeObserver = options.onAttempt ?? defaultObserver;
    if (!activeObserver) return;
    const observation: SignedAttemptObservation = {
      attempt,
      method,
      path: signedPath,
      credentialKind: credential.kind,
      timestamp: signed.timestamp,
      // Full hex is fine for ledger correlation; it is not the shared secret.
      signatureFingerprint: signed.signature.slice(0, 16),
      status,
      elapsedMs: Math.round(performance.now() - attemptStarted),
      ...extra,
    };
    // Fail closed: observer errors propagate so budgets cannot be bypassed.
    await activeObserver(observation);
  };

  // Exactly-once observation: only validateResponse / network failures produce
  // the error observation. Success observation runs AFTER that catch boundary so
  // a throwing success observer propagates without being re-observed as error.
  let raw: RawResponse;
  try {
    raw = await nodeRequest(url, method, headers, body, timeoutMs, maxBytes, signedPath);
  } catch (error) {
    await observe("error", {
      errorName: error instanceof Error ? error.name : "Error",
    });
    throw error;
  }

  let result: T | null;
  try {
    result = validateResponse<T>(
      raw,
      method,
      signedPath,
      allowUser404,
      credential.kind,
    );
  } catch (error) {
    await observe("error", {
      statusCode: raw.status,
      errorName: error instanceof Error ? error.name : "Error",
    });
    throw error;
  }

  await observe("success", { statusCode: raw.status });
  options.onCacheInfo?.(String(raw.headers["cf-cache-status"] ?? ""), raw.headers.age);
  return result;
}

function validateResponse<T>(
  raw: RawResponse,
  method: string,
  signedPath: string,
  allowUser404: boolean,
  credentialKind: ApiCredentialKind = "runtime",
): T | null {
  const { status, headers, body } = raw;

  if (status === 401) {
    throw new ApiAuthError(method, signedPath, credentialKind);
  }
  if (status === 429) {
    throw new ApiThrottledError(method, signedPath, parseRetryAfterMs(headers));
  }
  if (status === 404) {
    if (allowUser404) {
      return null;
    }
    throw new ApiContractError(method, signedPath, status);
  }
  if (status >= 500) {
    throw new ApiServerError(method, signedPath, status, parseRetryAfterMs(headers));
  }
  if (status < 200 || status >= 300) {
    throw new ApiRequestError(method, signedPath, status);
  }

  const contentType = String(headers["content-type"] ?? "").toLowerCase();
  if (!contentType.includes("application/json")) {
    throw new ApiPayloadError(
      `Expected JSON response for ${method} ${signedPath}, got "${contentType || "unknown"}".`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(body.toString("utf8"));
  } catch {
    throw new ApiPayloadError(
      `Malformed JSON response for ${method} ${signedPath}.`,
    );
  }

  return parsed as T;
}

/**
 * Signed CMS request with bounded retry. Regenerates the timestamp and
 * signature on every attempt. Retries only transport failures, 429, and
 * retryable 5xx (502/503/504). Honors Retry-After, capped at 2s; base backoff
 * is 250ms then 1s. Never retries 401, required 404, malformed payloads, or
 * configuration failures.
 */
export async function signedCmsRequestWithRetry<T>(
  options: SignedCmsRequestOptions & { allowUserResource404: true },
  retryOptions?: { maxAttempts?: number; budgetMs?: number },
): Promise<T | null>;
export async function signedCmsRequestWithRetry<T>(
  options: SignedCmsRequestOptions,
  retryOptions?: { maxAttempts?: number; budgetMs?: number },
): Promise<T>;
export async function signedCmsRequestWithRetry<T>(
  options: SignedCmsRequestOptions,
  retryOptions?: { maxAttempts?: number; budgetMs?: number },
): Promise<T | null> {
  const maxAttempts = retryOptions?.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const budgetMs = retryOptions?.budgetMs ?? LOGICAL_REQUEST_BUDGET_MS;
  // Monotonic elapsed time — immune to wall-clock adjustments during retries.
  const startedAt = performance.now();

  const remainingMs = () => Math.max(0, budgetMs - (performance.now() - startedAt));

  let lastError: unknown = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const remaining = remainingMs();
    if (remaining <= 0) {
      throw (
        lastError ??
        new ApiTransportError(
          `Logical request budget of ${budgetMs}ms exhausted before attempt ${attempt}.`,
        )
      );
    }

    // Cap per-attempt timeout to remaining budget so we never overrun it.
    const attemptTimeout = Math.min(
      options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      remaining,
    );

    try {
      return await signedCmsRequest<T>({
        ...options,
        timeoutMs: attemptTimeout,
        _attempt: attempt,
      });
    } catch (error) {
      lastError = error;
      if (!isRetryable(error) || attempt === maxAttempts) {
        throw error;
      }

      const afterAttemptRemaining = remainingMs();
      if (afterAttemptRemaining <= 0) {
        throw error;
      }

      const retryAfterMs =
        error instanceof ApiThrottledError || error instanceof ApiServerError
          ? error.retryAfterMs
          : null;
      const desiredDelay = Math.min(
        retryAfterMs ?? RETRY_BASE_DELAYS_MS[attempt - 1] ?? 1_000,
        RETRY_AFTER_CAP_MS,
      );
      // Never sleep past the remaining budget.
      const delay = Math.min(desiredDelay, afterAttemptRemaining);
      if (delay <= 0) {
        throw error;
      }
      await sleep(delay);
    }
  }
  throw lastError ?? new ApiTransportError("Retry loop exited without an error.");
}
