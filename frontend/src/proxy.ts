import { NextResponse } from "next/server";

import { getBackendOrigin, isServerApiConfigured } from "@/lib/api-config";
import {
  contentSecurityPolicy,
  defaultDenyContentSecurityPolicy,
  generateCspNonce,
  isNonceCspPath,
} from "@/lib/csp-headers";
import { isTranslationEligiblePath } from "@/lib/gtranslate";
import {
  cmsHostRoute,
  cmsHostUrl,
  classifyHost,
  publicCmsAction,
  publicHostUrl,
  readHostPolicy,
} from "@/lib/host-policy";

import type { CspScope } from "@/lib/csp-headers";
import type { NextRequest } from "next/server";


const CMS_DASHBOARD_PATTERN = /^\/cms\/dashboard(?:\/|$)/;
const CMS_LOGIN_PATH = "/cms/login";
const MAINTENANCE_PATH = "/maintenance";
const LEGACY_SESSION_COOKIE_NAME = "web-cms-session";
const LEGACY_COOKIE_DOMAIN = ".pn-tanahgrogot.go.id";
const CMS_SESSION_COOKIE_NAME = "web-cms-admin-session";

// Canonical session-cookie name. Resolved from the server-only SESSION_COOKIE
// env so Laravel and the proxy share one value. Bound at module load — restart
// the Node process after changing SESSION_COOKIE so this re-resolves. The
// contract has one canonical CMS cookie; stale or custom values fail closed.
const CONFIGURED_SESSION_COOKIE_NAME = process.env.SESSION_COOKIE?.trim();
const SESSION_COOKIE_NAME =
  CONFIGURED_SESSION_COOKIE_NAME === CMS_SESSION_COOKIE_NAME
    ? CONFIGURED_SESSION_COOKIE_NAME
    : CMS_SESSION_COOKIE_NAME;

function isDocumentRequest(request: NextRequest): boolean {
  if (request.headers.get("sec-fetch-dest") === "document") return true;

  return (request.headers.get("accept") ?? "")
    .split(",")
    .some((mediaType) => mediaType.trim().split(";")[0] === "text/html");
}

/** Expire legacy cookies on page navigations without poisoning asset caching. */
function expireLegacyAuthCookies(
  response: NextResponse,
  request: NextRequest,
): NextResponse {
  if (!isDocumentRequest(request)) return response;

  for (const cookie of [
    { name: LEGACY_SESSION_COOKIE_NAME, httpOnly: true },
    { name: "XSRF-TOKEN", httpOnly: false },
  ]) {
    for (const domain of [undefined, LEGACY_COOKIE_DOMAIN]) {
      const attributes = [
        `${cookie.name}=`,
        "Path=/",
        "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
        "Max-Age=0",
        ...(domain ? [`Domain=${domain}`] : []),
        ...(request.nextUrl.protocol === "https:" ? ["Secure"] : []),
        ...(cookie.httpOnly ? ["HttpOnly"] : []),
        "SameSite=Lax",
      ];
      response.headers.append("Set-Cookie", attributes.join("; "));
    }
  }

  return response;
}

const CACHE_TTL_MS = 30_000;
let healthCache: { timestamp: number; isMaintenance: boolean } = {
  timestamp: 0,
  isMaintenance: false,
};

const EXCLUDED_PREFIXES = ["/maintenance", "/_next", "/api"];

const STATIC_EXTENSIONS = [
  ".ico", ".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".avif",
  ".woff", ".woff2", ".ttf", ".eot", ".otf", ".css", ".js", ".map",
];

function isExcludedPath(pathname: string): boolean {
  for (const prefix of EXCLUDED_PREFIXES) {
    if (pathname.startsWith(prefix)) return true;
  }
  for (const ext of STATIC_EXTENSIONS) {
    if (pathname.endsWith(ext)) return true;
  }
  return false;
}

function isCmsPath(pathname: string): boolean {
  return pathname === "/cms" || pathname.startsWith("/cms/");
}

async function checkMaintenance(): Promise<boolean> {
  const now = Date.now();
  if (now - healthCache.timestamp < CACHE_TTL_MS) return healthCache.isMaintenance;

  // Nothing to probe when the backend base is not configured.
  if (!isServerApiConfigured()) {
    return false;
  }

  const healthUrl = `${getBackendOrigin()}/api/v1/health`;

  // Advisory maintenance authority. Rewrite ONLY on an authoritative payload:
  // HTTP 503 (Laravel/application maintenance) or HTTP 200 with parseable JSON
  // whose `maintenance === true`. Every other outcome — timeout, connection,
  // TLS/DNS failure, invalid JSON, 401/404/429/unrelated 5xx, or
  // `maintenance !== true` — fails OPEN so previously cached public content
  // stays reachable. Uncertainty is never cached as maintenance.
  try {
    const response = await fetch(healthUrl, {
      signal: AbortSignal.timeout(5_000),
    });

    if (response.status === 503) {
      healthCache = { timestamp: now, isMaintenance: true };
      return true;
    }

    if (response.status !== 200) {
      healthCache = { timestamp: now, isMaintenance: false };
      return false;
    }

    let data: { maintenance?: boolean };
    try {
      data = await response.json();
    } catch {
      healthCache = { timestamp: now, isMaintenance: false };
      return false;
    }

    const isMaintenance = data.maintenance === true;
    healthCache = { timestamp: now, isMaintenance };
    return isMaintenance;
  } catch {
    // Do NOT cache on network error — leave the stale cache (or no cache)
    // so the next request retries immediately instead of seeing false for CACHE_TTL_MS.
    return false;
  }
}

/** Private/no-store headers for authoritative maintenance rewrites. */
function applyMaintenanceNoStore(response: NextResponse): NextResponse {
  response.headers.set(
    "Cache-Control",
    "private, no-store, max-age=0, must-revalidate",
  );
  response.headers.set("CDN-Cache-Control", "no-store");
  response.headers.set("Surrogate-Control", "no-store");
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Expires", "0");
  return response;
}

/** Prevent outer shared caches from retaining public Next document/RSC responses. */
function applyPublicProxyNoStore(response: NextResponse): NextResponse {
  response.headers.set("CDN-Cache-Control", "no-store");
  response.headers.set("Surrogate-Control", "no-store");
  response.headers.set("X-LiteSpeed-Cache-Control", "no-cache");
  return response;
}

/** Host-boundary redirects remain reversible during cutover and rollback. */
function temporaryDocumentRedirect(target: URL, request: NextRequest): NextResponse {
  const response = NextResponse.redirect(target, 307);
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return expireLegacyAuthCookies(applyPublicProxyNoStore(response), request);
}

/**
 * The restrictive minimal 404.
 *
 * Served for an unrecognized or missing `Host`, and for a path that is
 * denied on a known host. It carries no application markup, no cookies, and
 * a default-deny CSP, so a denial can never become an execution context.
 */
function restrictiveNotFound(): NextResponse {
  return new NextResponse("Not Found", {
    status: 404,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Security-Policy": defaultDenyContentSecurityPolicy(),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}

function buildNonceHeaders(
  request: NextRequest,
  scope: CspScope,
  allowInPageTranslation: boolean,
): { requestHeaders: Headers; csp: string } {
  const nonce = generateCspNonce();
  const csp = contentSecurityPolicy(process.env.NODE_ENV === "production", {
    scope,
    allowInPageTranslation,
    nonce,
  });
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("content-security-policy", csp);
  requestHeaders.set("x-nonce", nonce);
  return { requestHeaders, csp };
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const policy = readHostPolicy();

  // The RAW Host header is the only trusted host signal. A forwarded-host
  // value is attacker-controllable and is never consulted.
  const role = classifyHost(request.headers.get("host"), policy);

  if (role === "unknown") {
    // No known host policy: serve nothing.
    return restrictiveNotFound();
  }

  if (role === "www") {
    // Canonicalize the www alias to the public apex before Next serves it.
    const apex = publicHostUrl(pathname, search, policy);
    if (!apex) return restrictiveNotFound();
    return expireLegacyAuthCookies(NextResponse.redirect(apex, 308), request);
  }

  if (role === "public") {
    const cmsAction = publicCmsAction(policy);
    if (cmsAction === "deny" && isCmsPath(pathname)) {
      // No CMS origin is configured: the CMS must never render on the public
      // origin.
      return restrictiveNotFound();
    }
    if (cmsAction === "redirect" && isCmsPath(pathname)) {
      // The CMS lives on its own host: move the request there with a
      // DOCUMENT redirect so cookies and CSP are recalculated for the
      // destination host.
      const target = cmsHostUrl(pathname, search, policy);
      if (!target) return restrictiveNotFound();
      return temporaryDocumentRedirect(target, request);
    }
  }

  if (role === "cms") {
    if (pathname === "/") {
      // The CMS host root is the CMS entry point, not a public content route.
      const target = cmsHostUrl(CMS_LOGIN_PATH, "", policy);
      if (!target) return restrictiveNotFound();
      return temporaryDocumentRedirect(target, request);
    }

    const route = cmsHostRoute(pathname);
    if (route === "deny") {
      // The public API namespace is public-host only.
      return restrictiveNotFound();
    }
    if (route === "redirect-public") {
      // Public content never renders on the CMS host.
      const target = publicHostUrl(pathname, search, policy);
      if (!target) return restrictiveNotFound();
      return temporaryDocumentRedirect(target, request);
    }
  }

  if (!isExcludedPath(pathname)) {
    if (await checkMaintenance()) {
      // Rewrite under the original URL and force private/no-store so HTML,
      // RSC, prefetch, and HEAD variants never poison an outer shared cache.
      const origin = role === "cms" ? policy.cmsOrigin : policy.publicOrigin;
      if (!origin) return restrictiveNotFound();
      const scope: CspScope = role === "cms" ? "cms" : "public";
      // The original path may be translation-eligible, but maintenance never
      // inherits the provider's permissions from that original document URL.
      const { requestHeaders, csp } = buildNonceHeaders(request, scope, false);
      const response = NextResponse.rewrite(new URL(MAINTENANCE_PATH, origin), {
        request: { headers: requestHeaders },
      });
      response.headers.set("Content-Security-Policy", csp);
      return expireLegacyAuthCookies(
        applyMaintenanceNoStore(response),
        request,
      );
    }
  }

  if (CMS_DASHBOARD_PATTERN.test(pathname)) {
    const hasSession = request.cookies.has(SESSION_COOKIE_NAME);
    if (!hasSession) {
      // The login target is built from the CONFIGURED origin of the host that
      // serves the CMS — never from the request URL, which a proxy may have
      // derived from an untrusted forwarded-host value.
      const origin = role === "cms" ? policy.cmsOrigin : policy.publicOrigin;
      if (!origin) return restrictiveNotFound();
      const loginUrl = new URL(CMS_LOGIN_PATH, origin);
      // Preserve query params — losing them dropped filters/context post-login.
      loginUrl.searchParams.set("redirect", pathname + search);
      return expireLegacyAuthCookies(NextResponse.redirect(loginUrl), request);
    }
  }

  const useNonceCsp =
    process.env.NODE_ENV === "production" &&
    !pathname.startsWith("/_next") &&
    !pathname.startsWith("/api") &&
    !STATIC_EXTENSIONS.some((ext) => pathname.endsWith(ext)) &&
    isNonceCspPath(pathname);

  let response: NextResponse;
  if (useNonceCsp) {
    const scope: CspScope = role === "cms" || isCmsPath(pathname) ? "cms" : "public";
    const allowInPageTranslation = scope === "public" && isTranslationEligiblePath(pathname);
    const { requestHeaders, csp } = buildNonceHeaders(request, scope, allowInPageTranslation);
    response = NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set("Content-Security-Policy", csp);
  } else {
    response = NextResponse.next();
  }

  if (isExcludedPath(pathname)) {
    return expireLegacyAuthCookies(response, request);
  }

  if (isCmsPath(pathname)) {
    // AUD-46: the dashboard shell must never be cached by a shared/CDN layer;
    // it is session-scoped even though the HTML itself carries no PII.
    response.headers.set(
      "Cache-Control",
      "private, no-store, max-age=0, must-revalidate",
    );

    return expireLegacyAuthCookies(response, request);
  }

  return expireLegacyAuthCookies(applyPublicProxyNoStore(response), request);
}

export const middleware = proxy;

export const config = {
  // Every request passes through the proxy, including static assets: an
  // unrecognized Host must fail closed for a chunk request too, not only for
  // documents. The maintenance probe is still skipped for excluded paths
  // (see `isExcludedPath`), so the broader matcher costs no extra probes.
  matcher: ["/:path*"],
};
