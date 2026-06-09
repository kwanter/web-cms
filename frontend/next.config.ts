import path from "node:path";

import type { NextConfig } from "next";

const IS_PRODUCTION = process.env.NODE_ENV === "production";

function backendOrigin(): string | null {
  const rawUrl = process.env.NEXT_PUBLIC_BACKEND_API_BASE_URL
    ?? process.env.BACKEND_API_BASE_URL;

  if (!rawUrl) return null;

  try {
    const url = new URL(rawUrl);
    return url.origin;
  } catch {
    return null;
  }
}

function contentSecurityPolicy(): string {
  const connectSrc = ["'self'", "http://localhost:8000", "http://127.0.0.1:8000"];
  const backend = backendOrigin();

  if (backend && !connectSrc.includes(backend)) {
    connectSrc.push(backend);
  }

  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${IS_PRODUCTION ? "" : " 'unsafe-eval'"}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: https:",
    `connect-src ${connectSrc.join(" ")}`,
    "frame-ancestors 'self'",
    "permissions-policy geolocation=(), microphone=(), camera=()",
  ].join("; ") + ";";
}

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins: process.env.NEXT_ALLOWED_DEV_ORIGIN ? [process.env.NEXT_ALLOWED_DEV_ORIGIN] : [],
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: contentSecurityPolicy() },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'geolocation=(), microphone=(), camera=()' },
        { key: 'Strict-Transport-Security', value: IS_PRODUCTION ? 'max-age=63072000; includeSubDomains; preload' : 'max-age=0' },
      ]
    }]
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
