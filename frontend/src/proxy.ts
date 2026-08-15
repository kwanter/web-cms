import { NextResponse } from "next/server";

import { getBackendOrigin, isServerApiConfigured } from "@/lib/api-config";

import type { NextRequest } from "next/server";


const CMS_DASHBOARD_PATTERN = /^\/cms\/dashboard(?:\/|$)/;
const CMS_LOGIN_PATH = "/cms/login";
const MAINTENANCE_PATH = "/maintenance";

// Canonical session-cookie name. Resolved from the server-only SESSION_COOKIE
// env so Laravel and the proxy share one value; the fallback matches the
// confirmed live cookie. Bound at module load — restart the Node process after
// changing SESSION_COOKIE so this re-resolves.
const SESSION_COOKIE_NAME =
  process.env.SESSION_COOKIE?.trim() || "web-cms-session";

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

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!isExcludedPath(pathname)) {
    if (await checkMaintenance()) {
      // Rewrite under the original URL and force private/no-store so HTML,
      // RSC, prefetch, and HEAD variants never poison an outer shared cache.
      return applyMaintenanceNoStore(
        NextResponse.rewrite(new URL(MAINTENANCE_PATH, request.url)),
      );
    }
  }

  if (CMS_DASHBOARD_PATTERN.test(pathname)) {
    const hasSession = request.cookies.has(SESSION_COOKIE_NAME);
    if (!hasSession) {
      const loginUrl = new URL(CMS_LOGIN_PATH, request.url);
      // Preserve query params — losing them dropped filters/context post-login.
      loginUrl.searchParams.set("redirect", pathname + request.nextUrl.search);
      return NextResponse.redirect(loginUrl);
    }
  }

  const response = NextResponse.next();

  if (isExcludedPath(pathname)) {
    return response;
  }

  if (isCmsPath(pathname)) {
    // AUD-46: the dashboard shell must never be cached by a shared/CDN layer;
    // it is session-scoped even though the HTML itself carries no PII.
    response.headers.set(
      "Cache-Control",
      "private, no-store, max-age=0, must-revalidate",
    );

    return response;
  }

  return applyPublicProxyNoStore(response);
}

export const middleware = proxy;

export const config = {
  matcher: [
    { source: "/((?!_next/static|_next/image|favicon.ico).*)" },
  ],
};
