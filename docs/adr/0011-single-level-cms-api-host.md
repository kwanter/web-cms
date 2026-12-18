# ADR-0011: Single-Level CMS API Host (`admin-api`) with Host-Only Cookies and JSON CSRF

- **Status:** Accepted
- **Date:** 2026-12-18
- **Supersedes / Amends:** Amends host naming, cookie scoping, CSRF bootstrap, and proxy gate assumptions in [ADR-0010](0010-cms-origin-isolation.md)

## Context

ADR-0010 isolated CMS authentication and admin writes onto `https://admin.pn-tanahgrogot.go.id` and `https://api.admin.pn-tanahgrogot.go.id` using `SESSION_DOMAIN=.admin.pn-tanahgrogot.go.id`. Two operational constraints broke that host topology:

1. **Cloudflare Universal SSL coverage:** Cloudflare Free Universal SSL certificates cover the apex and one wildcard level (`pn-tanahgrogot.go.id`, `*.pn-tanahgrogot.go.id`). Second-level hostnames such as `api.admin.pn-tanahgrogot.go.id` are not covered without Advanced Certificate Manager, forcing `api.admin.*` into DNS-only (`proxied: false`) mode.
2. **Direct-origin reachability failures:** Leaving `api.admin.pn-tanahgrogot.go.id` unproxied exposes browsers directly to origin network filtering and firewall drops (causing hung `GET /api/v1/auth/user` and dashboard failures on `admin.pn-tanahgrogot.go.id/cms/dashboard`).

Additionally, backend `AuthOriginConfig` previously synthesized the CMS API hostname mechanically as `api.<cmsHost>`, preventing deployment on a sibling single-level subdomain such as `admin-api.pn-tanahgrogot.go.id`.

## Decision

We adopt **single-level origin isolation** for the CMS API while preserving and strengthening ADR-0010's security boundary against the public site and `.pn-tanahgrogot.go.id` apex cookies:

1. **Explicit single-level CMS API origin (`admin-api.pn-tanahgrogot.go.id`):**
   - Production CMS API traffic moves from `https://api.admin.pn-tanahgrogot.go.id` to `https://admin-api.pn-tanahgrogot.go.id` (API base URL `https://admin-api.pn-tanahgrogot.go.id/api/v1`).
   - `AuthOriginConfig::cmsApiHost()` derives the non-local hostname directly from configured `CMS_API_URL` (`services.cms_api_url`) rather than prepending `api.` to `CMS_FRONTEND_URL`.
   - `AuthOriginConfig::validate()` enforces that `CMS_API_URL` is a valid HTTPS origin in the site's base domain and distinct from `APP_URL`, `FRONTEND_URL`, and `CMS_FRONTEND_URL`, and that `SANCTUM_STATEFUL_DOMAINS` includes both the CMS frontend host and the CMS API host (and no public frontend/API hosts).

2. **Host-only session cookies (`SESSION_DOMAIN=` empty/null):**
   - `SESSION_DOMAIN` MUST be empty (`null` / `""`) in production rather than `.admin.pn-tanahgrogot.go.id` or `.pn-tanahgrogot.go.id`.
   - Because `admin-api.pn-tanahgrogot.go.id` and `admin.pn-tanahgrogot.go.id` share the same site (`pn-tanahgrogot.go.id`), browsers send `SameSite=Lax; Secure; HttpOnly` session cookies scoped strictly to `admin-api.pn-tanahgrogot.go.id` on credentialed `fetch(..., { credentials: "include" })` requests from `https://admin.pn-tanahgrogot.go.id`, without leaking session or CSRF cookies to `admin.`, `www.`, or the apex domain.
   - Any non-empty `SESSION_DOMAIN` is rejected unless it covers both `CMS_FRONTEND_URL` and `CMS_API_URL` hosts while excluding the public `FRONTEND_URL` host (never `.pn-tanahgrogot.go.id`).

3. **Origin-locked JSON CSRF endpoint (`GET /api/v1/auth/csrf-token` + `X-CSRF-TOKEN`):**
   - Because cross-origin JavaScript on `admin.pn-tanahgrogot.go.id` cannot read host-only cookies set on `admin-api.pn-tanahgrogot.go.id`, Sanctum cookie reading via `document.cookie` (`XSRF-TOKEN`) is replaced by `GET /api/v1/auth/csrf-token` on the CMS API host.
   - `GET /api/v1/auth/csrf-token` runs inside the `v1/auth` middleware stack (`EnsureApiHost:cms`, `web` session middleware, `RequireCmsOrigin`, exact CORS origin match for `CMS_FRONTEND_URL`, `throttle:api`) and returns `{"csrf_token": "<token>"}` with `Cache-Control: private, no-store, max-age=0, must-revalidate` and `Cloudflare-CDN-Cache-Control: no-store`.
   - `frontend/src/lib/cms-admin/core.ts` and `auth.ts` cache the token in memory, send it as the `X-CSRF-TOKEN` request header (allowed in `config/cors.php`) on state-changing requests, and reset the cached token after login session regeneration, logout, and HTTP `419` responses.

4. **Client-authoritative `/cms/dashboard` auth gate and legacy cookie cleanup:**
   - Because host-only session cookies on `admin-api.pn-tanahgrogot.go.id` are never transmitted to Next.js at `admin.pn-tanahgrogot.go.id`, `frontend/src/proxy.ts` removes its server-side cookie-presence `307` redirect for `/cms/dashboard/*`.
   - Authentication gating for `/cms/dashboard/*` is enforced by `DashboardLayout` via `useAuth()` (`GET /api/v1/auth/user`), distinguishing unauthenticated `401` redirects from network/API availability errors.
   - `frontend/src/proxy.ts` retains host routing, `Cache-Control: private, no-store`, nonce CSP headers, public legacy cookie cleanup (`.pn-tanahgrogot.go.id`), and expires legacy `.admin.pn-tanahgrogot.go.id` cookies on CMS document responses.

## Consequences

- **Positive:** `admin-api.pn-tanahgrogot.go.id` is eligible for Cloudflare proxy + Universal SSL without paid certificate add-ons, preserves `SameSite=Lax` first-party site status, narrows session cookie blast radius to the CMS API host alone, and prevents CSRF cookies from living in JS-readable shared domain storage.
- **Negative / Trade-offs:** Initial document requests to `/cms/dashboard/*` pass through Next.js before `DashboardLayout` verifies the session client-side via `/api/v1/auth/user`; unauthenticated browsers briefly render the client loading shell before redirecting to `/cms/login`. Every state-changing browser session performs an initial `GET /api/v1/auth/csrf-token` round trip when no in-memory token is cached.
- **Operational Migration:** Production cutover requires configuring DNS + SSL for `admin-api.pn-tanahgrogot.go.id`, updating backend/frontend `.env` (`CMS_API_URL`, `SESSION_DOMAIN=`, `SANCTUM_STATEFUL_DOMAINS`, `NEXT_PUBLIC_BACKEND_API_BASE_URL`), rebuilding the frontend with the new `NEXT_PUBLIC_BACKEND_API_BASE_URL`, and removing `api.admin.pn-tanahgrogot.go.id` once traffic shifts.
