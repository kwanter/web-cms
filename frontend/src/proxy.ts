import { NextResponse } from "next/server";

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

async function checkMaintenance(): Promise<boolean> {
  const now = Date.now();
  if (now - healthCache.timestamp < CACHE_TTL_MS) return healthCache.isMaintenance;

  const configuredUrl = process.env.BACKEND_API_BASE_URL;
  if (!configuredUrl) return false;

  const healthUrl = `${configuredUrl.replace(/\/api\/v1\/public\/?$/, "")}/api/v1/health`;

  try {
    const response = await fetch(healthUrl, {
      signal: AbortSignal.timeout(5_000),
    });
    if (response.status === 503) {
      healthCache = { timestamp: now, isMaintenance: true };
      return true;
    }
    const data: { maintenance?: boolean } = await response.json();
    const isMaintenance = !response.ok || data.maintenance === true;
    healthCache = { timestamp: now, isMaintenance };
    return isMaintenance;
  } catch {
    healthCache = { timestamp: now, isMaintenance: true };
    return true;
  }
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!isExcludedPath(pathname)) {
    if (await checkMaintenance()) {
      return NextResponse.rewrite(new URL(MAINTENANCE_PATH, request.url));
    }
  }

  if (CMS_DASHBOARD_PATTERN.test(pathname)) {
    const hasSession = request.cookies.has(SESSION_COOKIE_NAME);
    if (!hasSession) {
      const loginUrl = new URL(CMS_LOGIN_PATH, request.url);
      loginUrl.searchParams.set("redirect", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const middleware = proxy;

export const config = {
  matcher: [
    { source: "/((?!_next/static|_next/image|favicon.ico).*)" },
  ],
};
