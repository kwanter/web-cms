import path from "node:path";

import { getBrowserApiBase } from "./src/lib/api-config";

import type { NextConfig } from "next";

const IS_PRODUCTION = process.env.NODE_ENV === "production";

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

function contentSecurityPolicy(): string {
  // Dev-only backend origins must never appear in a production CSP (AUD-07).
  // connect-src only needs the browser-visible backend origin; server-only
  // bases are never reached by the browser.
  const connectSrc = IS_PRODUCTION
    ? ["'self'"]
    : ["'self'", "http://localhost:8000", "http://127.0.0.1:8000"];
  const backend = backendOrigin();

  if (backend && !connectSrc.includes(backend)) {
    connectSrc.push(backend);
  }

  return [
    "default-src 'self'",
    // 'unsafe-inline' re-accepted per docs/adr-003-csp-unsafe-inline.md
    // (re-open trigger: stored-XSS finding or first-class nonce support).
    // Status 2026-09-01: the trigger was met; the stored-XSS injection paths
    // are closed (URL validation per plan-security-remediation-2026-09-01),
    // but 'unsafe-inline' stays load-bearing until nonce CSP lands (ADR-004).
    `script-src 'self' 'unsafe-inline'${IS_PRODUCTION ? "" : " 'unsafe-eval'"}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: https:",
    `connect-src ${connectSrc.join(" ")}`,
    "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com",
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ") + ";";
}

const nextConfig: NextConfig = {
  output: "standalone",
  // sanitize-html's postcss dependency gets externalized by Turbopack behind a
  // hash-suffixed module id that its SSR loader then fails to resolve in the
  // docker dev container ("Cannot find module 'postcss-<hash>'"). Requiring it
  // natively from node_modules sidesteps that machinery.
  serverExternalPackages: ["sanitize-html"],
  experimental: {
    // cPanel's backend handles runtime traffic but stalls under Next's default
    // cross-worker prerender fan-out. Keep deploy builds within its capacity.
    staticGenerationMaxConcurrency: 2,
  },
  allowedDevOrigins: process.env.NEXT_ALLOWED_DEV_ORIGIN ? [process.env.NEXT_ALLOWED_DEV_ORIGIN] : [],
  async headers() {
    const securityHeaders = [
      { key: "Content-Security-Policy", value: contentSecurityPolicy() },
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "geolocation=(), microphone=(), camera=()" },
      {
        key: "Strict-Transport-Security",
        value: IS_PRODUCTION
          ? "max-age=63072000; includeSubDomains; preload"
          : "max-age=0",
      },
    ];

    // Authoritative maintenance must be private/no-store at every proxy layer
    // (HTML, RSC, router-prefetch, HEAD). Applied to /maintenance and inherited
    // by middleware rewrites that surface the maintenance page under the
    // original public URL.
    const maintenanceNoStore = [
      {
        key: "Cache-Control",
        value: "private, no-store, max-age=0, must-revalidate",
      },
      { key: "CDN-Cache-Control", value: "no-store" },
      { key: "Surrogate-Control", value: "no-store" },
      { key: "Pragma", value: "no-cache" },
      { key: "Expires", value: "0" },
    ];

    return [
      {
        source: "/maintenance",
        headers: [...securityHeaders, ...maintenanceNoStore],
      },
      {
        source: "/maintenance/:path*",
        headers: [...securityHeaders, ...maintenanceNoStore],
      },
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        // AUD-44: preview pages carry signed capability URLs; never leak them
        // to external sites via Referer. Declared last so this wins for
        // /preview/* over the catch-all rule above.
        source: "/preview/:path*",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
    ];
  },
  images: {
    formats: ["image/avif", "image/webp"],
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "api.pn-tanahgrogot.go.id",
        pathname: "/storage/**",
      },
      {
        protocol: "http",
        hostname: "localhost",
        port: "8000",
        pathname: "/storage/**",
      },
    ],
  },
  poweredByHeader: false,
  turbopack: {
    root: path.resolve(__dirname),
  },
};

export default nextConfig;
