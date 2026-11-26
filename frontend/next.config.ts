import path from "node:path";

import { contentSecurityPolicy } from "./src/lib/csp-headers";
import { translationCspSourcePatterns } from "./src/lib/gtranslate";
import {
  hostGroupMatchValue,
  hostMatchValue,
  nonMatchingHostMatchValue,
  readHostPolicy,
} from "./src/lib/host-policy";

import type { CspScope } from "./src/lib/csp-headers";
import type { NextConfig } from "next";

const IS_PRODUCTION = process.env.NODE_ENV === "production";

/**
 * The host policy is resolved at BUILD time: `headers()` is evaluated once
 * and the resulting rules are serialized into the standalone output. Both
 * `FRONTEND_URL` (public host) and `CMS_FRONTEND_URL` (CMS host) must be
 * present in the build environment for the host-scoped policies to exist.
 */
const hostPolicy = readHostPolicy();
const allPublicHosts = [
  hostPolicy.publicHost,
  ...(hostPolicy.publicAliases ?? []),
].filter((h): h is string => Boolean(h));
const publicHostMatch = hostGroupMatchValue(allPublicHosts);
const cmsHostMatch = hostMatchValue(hostPolicy.cmsHost);
/**
 * The base policy is bound to "a host that is neither the public host, nor
 * any public alias, nor the CMS host", so it never intersects — and never
 * shadows — the host-scoped policies below.
 */
const otherHostMatch = nonMatchingHostMatchValue([
  ...allPublicHosts,
  hostPolicy.cmsHost,
]);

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
    // next 16.3.4's app-server reads experimental.instantInsights.validation
    // Level unguarded at render time, but the config snapshot serialized into
    // server.js only carries it if it is set explicitly — without this, every
    // app-route render crashes with "Cannot read properties of undefined
    // (reading 'validationLevel')" on the cPanel server.js startup path.
    instantInsights: { validationLevel: "warning" },
  },
  allowedDevOrigins: process.env.NEXT_ALLOWED_DEV_ORIGIN ? [process.env.NEXT_ALLOWED_DEV_ORIGIN] : [],
  async headers() {
    const securityHeadersWithoutCsp = [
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

    const securityHeadersFor = (
      scope: CspScope,
      allowInPageTranslation = false,
    ) => [
      {
        key: "Content-Security-Policy",
        value: contentSecurityPolicy(IS_PRODUCTION, { scope, allowInPageTranslation }),
      },
      ...securityHeadersWithoutCsp,
    ];

    const noNonceCondition = { type: "header" as const, key: "x-nonce" };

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

    // The GTranslate Free script and translation endpoint are allowed only on
    // the PUBLISHED PUBLIC host and only on the routes whose UI can activate
    // translation. Every rule below carries the public-host condition, so the
    // provider origins can never reach the CMS, the API, or an unknown host.
    const translationHeaders = publicHostMatch
      ? translationCspSourcePatterns().map((source) => ({
          source,
          has: [{ type: "host" as const, value: publicHostMatch }],
          missing: [noNonceCondition],
          headers: securityHeadersFor("public", true),
        }))
      : [];

    return [
      {
        source: "/maintenance",
        headers: [...securityHeadersWithoutCsp, ...maintenanceNoStore],
      },
      {
        source: "/maintenance/:path*",
        headers: [...securityHeadersWithoutCsp, ...maintenanceNoStore],
      },
      {
        // KL-002: the pdf.js worker must arrive with a JavaScript MIME type —
        // module scripts fail strict MIME checks when the host default for
        // this extension is application/octet-stream. Declared before the
        // catch-all so the app owns the worker's Content-Type.
        source: "/pdf.worker.min.js",
        headers: [{ key: "Content-Type", value: "text/javascript" }],
      },
      {
        // Base policy for any host that is neither the public host nor the
        // CMS host. It grants no trust: no provider origin, no admin API, no
        // public media origin.
        source: "/:path*",
        ...(otherHostMatch
          ? { has: [{ type: "host" as const, value: otherHostMatch }] }
          : {}),
        missing: [noNonceCondition],
        headers: securityHeadersFor("default"),
      },
      ...(publicHostMatch
        ? [
            {
              // The published public site: public media, never the CMS API.
              source: "/:path*",
              has: [{ type: "host" as const, value: publicHostMatch }],
              missing: [noNonceCondition],
              headers: securityHeadersFor("public"),
            },
          ]
        : []),
      ...(cmsHostMatch
        ? [
            {
              // The credentialed CMS: its own admin API, never the provider.
              source: "/:path*",
              has: [{ type: "host" as const, value: cmsHostMatch }],
              missing: [noNonceCondition],
              headers: securityHeadersFor("cms"),
            },
          ]
        : []),
      ...translationHeaders,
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
