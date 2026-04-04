import { NextResponse } from "next/server";

import type { NextRequest } from "next/server";

const CMS_DASHBOARD_PATTERN = /^\/dashboard(?:\/|$)/;
const CMS_LOGIN_PATH = "/login";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Only protect /cms/dashboard/* routes
  if (!CMS_DASHBOARD_PATTERN.test(pathname)) {
    return NextResponse.next();
  }

  // Check for session cookie presence
  // Laravel sets the session cookie (default name: "laravel_session")
  const hasSession = request.cookies.has("laravel_session");

  if (!hasSession) {
    const loginUrl = new URL(CMS_LOGIN_PATH, request.url);
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/login"],
};
