/**
 * Frontend host policy — the single source of truth for "which host is this
 * request for, and what may be served on it".
 *
 * The frontend application serves two distinct security surfaces from one
 * Node process:
 *
 *  - the PUBLISHED PUBLIC site on the configured public origin, and
 *  - the CREDENTIALED CMS on its own (`admin`) origin.
 *
 * Both are derived from configuration, never from a hardcoded production
 * fallback: `FRONTEND_URL` is the public origin and `CMS_FRONTEND_URL` is the
 * CMS origin. Shared-host mode is permitted only on a loopback hostname in
 * non-production development. Colliding production host identities fail closed.
 *
 * Host identity is read from the RAW `Host` header. A forwarded-host value
 * (`X-Forwarded-Host`) is attacker-controllable and is never consulted.
 */

// RELATIVE import on purpose: this module is loaded by `next.config.ts`,
// which Next transpiles to a CommonJS file and `require`s WITHOUT the "@/"
// path alias. A relative import keeps the build-time config graph loadable
// (same convention as `csp-headers.ts`).
import { getCmsFrontendOrigin, getFrontendOrigin } from "./api-config";

export type FrontendHostRole = "public" | "cms" | "www" | "unknown";

export type HostPolicy = {
  /** Configured public origin, e.g. `https://pn-tanahgrogot.go.id`. */
  publicOrigin: string | null;
  /** Public hostname (no port), lowercase. */
  publicHost: string | null;
  /** Configured CMS origin, e.g. `https://admin.pn-tanahgrogot.go.id`. */
  cmsOrigin: string | null;
  /** CMS hostname (no port), lowercase. */
  cmsHost: string | null;
  /** The `www.` alias of the public host, when one exists. */
  wwwHost: string | null;
  /**
   * Extra hostnames that serve the public site exactly like `publicHost`
   * (e.g. a staging host during a cutover rehearsal). They come from the
   * operator-set `FRONTEND_PUBLIC_HOST_ALIASES` env var (comma-separated) —
   * never from a request header — so the trust decision stays with the
   * operator. Entries colliding with the public, www or CMS host are dropped.
   */
  publicAliases: string[];
};

/** Hostname of an origin, lowercased. Null for a missing/invalid origin. */
export function hostnameOf(origin: string | null | undefined): string | null {
  if (!origin) return null;
  try {
    return new URL(origin).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Normalize a raw `Host` header to a comparable hostname: lowercase, port
 * stripped. A malformed value (a path, userinfo, an empty label) is rejected
 * outright so it can never be matched against a configured host.
 */
export function normalizeHostHeader(
  hostHeader: string | null | undefined,
): string | null {
  if (typeof hostHeader !== "string") return null;
  const trimmed = hostHeader.trim().toLowerCase();
  if (!trimmed) return null;

  const authority = /^(\[[0-9a-f:.]+\]|[a-z0-9-]+(?:\.[a-z0-9-]+)*)(?::([0-9]+))?$/.exec(trimmed);
  if (!authority) return null;
  const [, host, port] = authority;
  if (!host || (port !== undefined && (Number(port) < 1 || Number(port) > 65_535))) return null;
  if (!host.startsWith("[") && host.split(".").some((label) => label.startsWith("-") || label.endsWith("-"))) return null;
  try {
    // Let the platform validate IPv6 syntax and numeric host authorities.
    new URL(`http://${trimmed}`);
  } catch {
    return null;
  }
  return host;
}

function canShareDevelopmentHost(host: string | null): boolean {
  return process.env.NODE_ENV !== "production"
    && host !== null
    && ["localhost", "127.0.0.1", "[::1]"].includes(host);
}

/**
 * The `www.` alias of the public host. A host that already starts with
 * `www.` is its own apex, and a single-label development host (`localhost`)
 * has no meaningful `www` alias.
 */
function deriveWwwAlias(publicHost: string | null): string | null {
  if (!publicHost) return null;
  if (publicHost.startsWith("www.")) return null;
  if (publicHost.split(".").length < 2) return null;
  return `www.${publicHost}`;
}

/**
 * Parse `FRONTEND_PUBLIC_HOST_ALIASES` (comma-separated hostnames) into a
 * normalized alias list. Every entry passes through `normalizeHostHeader`, so
 * a malformed value is dropped rather than weakening classification. Entries
 * equal to the public, www or CMS host are dropped too: an alias must never
 * redefine an already-configured surface (fail closed).
 */
function readPublicHostAliases(
  publicHost: string | null,
  wwwHost: string | null,
  cmsHost: string | null,
): string[] {
  const raw = process.env.FRONTEND_PUBLIC_HOST_ALIASES;
  if (!raw) return [];
  const reserved = new Set([publicHost, wwwHost, cmsHost].filter((h): h is string => Boolean(h)));
  const aliases: string[] = [];
  for (const entry of raw.split(",")) {
    const host = normalizeHostHeader(entry);
    if (!host || reserved.has(host) || aliases.includes(host)) continue;
    aliases.push(host);
  }
  return aliases;
}

/** Read the host policy from the current configuration. */
export function readHostPolicy(): HostPolicy {
  const publicOrigin = getFrontendOrigin();
  const cmsOrigin = getCmsFrontendOrigin();
  const publicHost = hostnameOf(publicOrigin);
  const cmsHost = hostnameOf(cmsOrigin);

  if (publicHost && publicHost === cmsHost && !canShareDevelopmentHost(publicHost)) {
    return { publicOrigin: null, publicHost: null, cmsOrigin: null, cmsHost: null, wwwHost: null, publicAliases: [] };
  }

  const wwwHost = deriveWwwAlias(publicHost);
  return {
    publicOrigin,
    publicHost,
    cmsOrigin,
    cmsHost,
    wwwHost,
    publicAliases: readPublicHostAliases(publicHost, wwwHost, cmsHost),
  };
}

/**
 * Classify a request host against the configured hosts. Only an EXACT match
 * on a configured hostname is recognised; everything else — including a
 * missing host header — is unknown and must fail closed.
 */
export function classifyHost(
  hostHeader: string | null | undefined,
  policy: HostPolicy = readHostPolicy(),
): FrontendHostRole {
  const host = normalizeHostHeader(hostHeader);
  if (!host) return "unknown";

  if (policy.publicHost && host === policy.publicHost) return "public";
  if (policy.publicAliases?.includes(host)) return "public";
  if (policy.cmsHost && host === policy.cmsHost) return "cms";
  if (policy.wwwHost && host === policy.wwwHost) return "www";
  return "unknown";
}

/**
 * What the PUBLIC host does with the CMS paths:
 *
 *  - `redirect` — the CMS lives on its own host: move the request there.
 *  - `serve`    — single-host mode: the CMS shares the public origin.
 *  - `deny`     — no CMS origin is configured: the CMS must not render on
 *                  the public origin (fail closed).
 */
export function publicCmsAction(policy: HostPolicy): "redirect" | "serve" | "deny" {
  if (!policy.cmsHost) return "deny";
  if (policy.cmsHost === policy.publicHost) {
    return canShareDevelopmentHost(policy.publicHost) ? "serve" : "deny";
  }
  return "redirect";
}

/** What the CMS host does with a request path. */
export type CmsHostRoute = "serve" | "redirect-public" | "deny";

/** Path prefixes the CMS host serves itself. */
const CMS_SERVED_PREFIXES = ["/cms", "/_next", "/assets"] as const;

/** Exact paths the CMS host serves itself (runtime/static assets). */
const CMS_SERVED_PATHS = ["/pdf.worker.min.js", "/maintenance"] as const;

/**
 * Route a path on the CMS host.
 *
 * The CMS host serves the CMS paths and the runtime/static paths the CMS
 * shell needs. `/api/public/*` is a PUBLIC namespace and is denied here. Every
 * other path is a public content route and is redirected to the public host.
 */
export function cmsHostRoute(pathname: string): CmsHostRoute {
  if (pathname === "/api/health") return "serve";
  if (pathname === "/api/public" || pathname.startsWith("/api/public/")) {
    return "deny";
  }
  if (pathname === "/api/attachment" || pathname.startsWith("/api/attachment/")) {
    return "serve";
  }
  for (const prefix of CMS_SERVED_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) return "serve";
  }
  for (const exact of CMS_SERVED_PATHS) {
    if (pathname === exact) return "serve";
  }
  return "redirect-public";
}

function safeOriginTarget(
  pathname: string,
  search: string,
  origin: string | null,
): URL | null {
  if (!origin) return null;
  if (!pathname.startsWith("/") || pathname.startsWith("//") || pathname.startsWith("/\\")) {
    return null;
  }
  try {
    const target = new URL(`${pathname}${search}`, origin);
    return target.origin === origin ? target : null;
  } catch {
    return null;
  }
}

/**
 * Build an absolute URL on the configured public origin. Null when no public
 * origin is configured or the target path resolves off-origin (the caller
 * must then fail closed).
 */
export function publicHostUrl(
  pathname: string,
  search: string,
  policy: HostPolicy,
): URL | null {
  return safeOriginTarget(pathname, search, policy.publicOrigin);
}

/**
 * Build an absolute URL on the configured CMS origin. Null when no CMS origin
 * is configured or the target path resolves off-origin (the caller must then
 * fail closed).
 */
export function cmsHostUrl(
  pathname: string,
  search: string,
  policy: HostPolicy,
): URL | null {
  return safeOriginTarget(pathname, search, policy.cmsOrigin);
}

/**
 * A `has: [{ type: "host" }]` matcher value for a configured hostname.
 *
 * Next compiles the value as `new RegExp("^" + value + "$")`, so the hostname
 * is escaped before it is embedded. A null hostname means "no host rule".
 */
export function hostMatchValue(hostname: string | null): string | null {
  if (!hostname) return null;
  return hostname.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * A `has: [{ type: "host" }]` matcher value that matches ANY host in the given
 * list. Emits a single escaped regex alternation when there are two or more,
 * a plain escaped hostname when there is one, and null when none.
 */
export function hostGroupMatchValue(
  hostnames: Array<string | null | undefined>,
): string | null {
  const escaped = hostnames
    .filter((hostname): hostname is string => Boolean(hostname))
    .map((hostname) => hostMatchValue(hostname) as string);
  if (escaped.length === 0) return null;
  if (escaped.length === 1) return escaped[0];
  return `(?:${escaped.join("|")})`;
}

/**
 * A `has: [{ type: "host" }]` matcher value that matches every host EXCEPT
 * the given ones.
 *
 * This is what keeps the base policy from intersecting the host-scoped
 * policies: the base rule is bound to "a host that is neither the public host
 * nor the CMS host" instead of shadowing them with a plain catch-all. Null
 * means "no host is excluded" — the caller then emits the rule without a
 * host condition.
 */
export function nonMatchingHostMatchValue(
  hostnames: Array<string | null | undefined>,
): string | null {
  const escaped = hostnames
    .filter((hostname): hostname is string => Boolean(hostname))
    .map((hostname) => hostMatchValue(hostname) as string);
  if (escaped.length === 0) return null;
  return `(?!(?:${escaped.join("|")})$).*`;
}
