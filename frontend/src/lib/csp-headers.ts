import { getBrowserApiBase, getPublicMediaOrigin } from "./api-config";
import { EMBED_HOSTS } from "./embed-hosts";
import { GT_PROVIDER_CSP_REQUIREMENTS } from "./gtranslate";

/**
 * Which security surface a policy applies to.
 *
 * - `default` — the base policy. It grants no trust: no provider origin, no
 *   CMS admin API, no public media origin. It applies to any host that is
 *   neither the configured public host nor the configured CMS host.
 * - `public`  — the published public site. It may load public media from the
 *   public media origin and (on the allowlisted routes only) the translation
 *   provider. It must NEVER reach the CMS admin API.
 * - `cms`     — the credentialed CMS. It may reach its own admin API and may
 *   preview public media. It must NEVER reach the translation provider.
 */
export type CspScope = "default" | "public" | "cms";

const NONCE_VALUE_PATTERN = /^[A-Za-z0-9+/_-]+={0,2}$/;

const NONCE_EXACT_OR_PREFIX_PATHS = [
  "/cms",
  "/maintenance",
  "/pencarian",
  "/jadwal-sidang",
] as const;

const NONCE_SUBTREE_PREFIXES = [
  "/preview/posts/",
  "/preview/pages/",
] as const;

/** Generates a 128-bit cryptographic nonce encoded as standard base64. */
export function generateCspNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

/**
 * True for credentialed CMS routes and intentionally dynamic public/system
 * routes that receive per-request nonce CSP in production. Static ISR public
 * routes return false so Full Route Cache stays intact.
 */
export function isNonceCspPath(pathname: string): boolean {
  for (const prefix of NONCE_EXACT_OR_PREFIX_PATHS) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return true;
    }
  }
  for (const prefix of NONCE_SUBTREE_PREFIXES) {
    if (pathname.startsWith(prefix)) {
      return true;
    }
  }
  return false;
}

/**
 * Origin the browser actually connects to (admin/auth/Sanctum). CSP connect-src
 * only needs to whitelist the browser-visible backend origin — server-only
 * bases are never reached by the browser. Routed through the canonical browser
 * resolver; wrapped so a misconfigured value never aborts the build.
 */
function adminApiOrigin(): string | null {
  try {
    return new URL(getBrowserApiBase()).origin;
  } catch {
    return null;
  }
}

/**
 * Public media origin (public API/storage host). Public images, videos and
 * PDF attachments are served from here. Wrapped so a misconfigured value never
 * aborts the build.
 */
function publicMediaOrigin(): string | null {
  try {
    return getPublicMediaOrigin();
  } catch {
    return null;
  }
}

/**
 * The default-deny policy.
 *
 * Used for responses that must not run any application code at all: an
 * unrecognized or missing `Host`, and paths that are denied on a known host.
 * It grants nothing — no script, no style, no image, no connection — so a
 * denial can never be upgraded into an execution context.
 */
export function defaultDenyContentSecurityPolicy(): string {
  return [
    "default-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "script-src 'none'",
    "style-src 'none'",
    "img-src 'none'",
    "font-src 'none'",
    "connect-src 'none'",
    "media-src 'none'",
    "frame-src 'none'",
    "worker-src 'none'",
  ].join("; ") + ";";
}

/**
 * Content-Security-Policy header value. Pure function of `isProduction` so
 * tests can exercise both branches (audit 2026-09-05 T2); `next.config.ts`
 * supplies the NODE_ENV-derived flag. frame-src is generated from the shared
 * EMBED_HOSTS list — the same set the mappers and the sanitizer enforce — so
 * an iframe that passes validation is never frame-blocked.
 */
export function contentSecurityPolicy(
  isProduction: boolean,
  options: { allowInPageTranslation?: boolean; scope?: CspScope; nonce?: string } = {},
): string {
  const scope = options.scope ?? "default";
  // Dev-only backend origins must never appear in a production CSP (AUD-07).
  // connect-src only needs the browser-visible backend origin; server-only
  // bases are never reached by the browser.
  const connectSrc = isProduction
    ? ["'self'"]
    : ["'self'", "http://localhost:8000", "http://127.0.0.1:8000"];
  const validNonce =
    isProduction && options.nonce && NONCE_VALUE_PATTERN.test(options.nonce)
      ? options.nonce
      : null;
  const scriptSrc = validNonce
    ? ["'self'", `'nonce-${validNonce}'`, "'strict-dynamic'"]
    : ["'self'", "'unsafe-inline'", ...(isProduction ? [] : ["'unsafe-eval'"])];

  const admin = adminApiOrigin();
  const media = publicMediaOrigin();

  // Only the CMS surface may reach the credentialed admin API. The public
  // surface must not: a public page must never be able to talk to the CMS
  // API, not even cross-origin.
  if (scope === "cms" && admin && !connectSrc.includes(admin)) {
    connectSrc.push(admin);
  }

  // The translation provider is granted only on the public surface, and only
  // when the route is explicitly eligible.
  if (scope === "public" && options.allowInPageTranslation) {
    scriptSrc.push(...GT_PROVIDER_CSP_REQUIREMENTS.scriptSrc);
    connectSrc.push(...GT_PROVIDER_CSP_REQUIREMENTS.connectSrc);
  }

  // Cloudflare uses the page nonce when present and reports to same-origin /cdn-cgi/rum.
  if (isProduction && scope === "public" && !validNonce) {
    scriptSrc.push("https://static.cloudflareinsights.com");
  }

  const frameSrc = ["'self'", ...[...EMBED_HOSTS].map((host) => `https://${host}`).sort()];
  // Direct public PDF iframe previews load from the public media origin; the
  // CMS additionally frames admin-API media for its own previews.
  if (scope === "public") {
    frameSrc.push("https://www.google.com/maps");
    if (media && !frameSrc.includes(media)) frameSrc.push(media);
  }
  if (scope === "cms") {
    if (media && !frameSrc.includes(media)) frameSrc.push(media);
    if (admin && !frameSrc.includes(admin)) frameSrc.push(admin);
  }

  // Public video playback streams from the public media origin; the CMS also
  // previews admin-API media.
  const mediaSrc = ["'self'"];
  if (scope === "public" && media && !mediaSrc.includes(media)) {
    mediaSrc.push(media);
  }
  if (scope === "cms") {
    // Gallery poster capture loads the selected file into a local video element.
    mediaSrc.push("blob:");
    if (media && !mediaSrc.includes(media)) mediaSrc.push(media);
    if (admin && !mediaSrc.includes(admin)) mediaSrc.push(admin);
  }

  return [
    "default-src 'self'",
    // 'unsafe-inline' re-accepted per docs/adr-003-csp-unsafe-inline.md
    // (re-open trigger: stored-XSS finding or first-class nonce support).
    // Status 2026-09-01: the trigger was met; the stored-XSS injection paths
    // are closed (URL validation per plan-security-remediation-2026-09-01),
    // but 'unsafe-inline' stays load-bearing until nonce CSP lands (ADR-004).
    `script-src ${scriptSrc.join(" ")}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    // Local File previews use object URLs; do not extend blob access to other directives.
    "img-src 'self' data: https: blob:",
    `connect-src ${connectSrc.join(" ")}`,
    `frame-src ${frameSrc.join(" ")}`,
    `media-src ${mediaSrc.join(" ")}`,
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ") + ";";
}
