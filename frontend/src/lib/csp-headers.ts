import { getBrowserApiBase } from "./api-config";
import { EMBED_HOSTS } from "./embed-hosts";
import { GT_PROVIDER_CSP_REQUIREMENTS } from "./gtranslate";

/**
 * Origin the browser actually connects to (admin/auth/Sanctum). CSP connect-src
 * only needs to whitelist the browser-visible backend origin — server-only
 * bases are never reached by the browser. Routed through the canonical browser
 * resolver; wrapped so a misconfigured value never aborts the build.
 */
function backendOrigin(): string | null {
  try {
    return new URL(getBrowserApiBase()).origin;
  } catch {
    return null;
  }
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
  options: { allowInPageTranslation?: boolean } = {},
): string {
  // Dev-only backend origins must never appear in a production CSP (AUD-07).
  // connect-src only needs the browser-visible backend origin; server-only
  // bases are never reached by the browser.
  const connectSrc = isProduction
    ? ["'self'"]
    : ["'self'", "http://localhost:8000", "http://127.0.0.1:8000"];
  const scriptSrc = ["'self'", "'unsafe-inline'", ...(isProduction ? [] : ["'unsafe-eval'"])];
  const backend = backendOrigin();

  if (backend && !connectSrc.includes(backend)) {
    connectSrc.push(backend);
  }

  if (options.allowInPageTranslation) {
    scriptSrc.push(...GT_PROVIDER_CSP_REQUIREMENTS.scriptSrc);
    connectSrc.push(...GT_PROVIDER_CSP_REQUIREMENTS.connectSrc);
  }

  const frameSrc = ["'self'", ...[...EMBED_HOSTS].map((host) => `https://${host}`).sort()].join(
    " ",
  );
  const mediaSrc = ["'self'", ...(backend ? [backend] : [])].join(" ");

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
    `frame-src ${frameSrc}`,
    `media-src ${mediaSrc}`,
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ") + ";";
}
