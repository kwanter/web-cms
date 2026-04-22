import { NextResponse } from "next/server";

import type { NextRequest } from "next/server";

const CMS_DASHBOARD_PATTERN = /^\/cms\/dashboard(?:\/|$)/;
const CMS_LOGIN_PATH = "/cms/login";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Only protect /cms/dashboard/* routes
  if (!CMS_DASHBOARD_PATTERN.test(pathname)) {
    return NextResponse.next();
  }

  // Laravel sets the session cookie (name based on APP_NAME, default: "laravel-session")
  const hasSession = request.cookies.has("laravel-session");

  if (!hasSession) {
    const loginUrl = new URL(CMS_LOGIN_PATH, request.url);
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

// Alias for backwards compatibility
export const middleware = proxy;

export const config = {
  matcher: ["/cms/dashboard/:path*", "/cms/login"],
};
