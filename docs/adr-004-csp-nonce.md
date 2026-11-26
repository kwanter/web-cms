# ADR-004: Tiered Nonce CSP (`script-src 'nonce-<value>' 'strict-dynamic'`)

**Date:** 2026-11-26
**Status:** Accepted (supersedes ADR-003 for credentialed CMS and dynamic routes).

## Context

`run-7` carried finding `frontend.csp.unsafe-inline-script-src` (`SEC-10`, reopened under ADR-003): `contentSecurityPolicy()` in `frontend/src/lib/csp-headers.ts` emitted `script-src 'self' 'unsafe-inline'` across all production routes.

Two architectural facts in Next.js 16 App Router govern how `'unsafe-inline'` can be removed:

1. **Dynamic inline bootstrap scripts:** Every rendered App Router page emits inline `<script>` tags (`self.__next_f.push(...)`) whose contents vary with dynamic RSC payloads, so static SHA-256 script hashes cannot cover them.
2. **cPanel Full Route Cache ISR protection:** Public read transport (`frontend/src/lib/cms-transport.ts`) intentionally bypasses Next.js Data Cache because HMAC timestamps vary per request. Unauthenticated public listing and article routes rely on 60s/30s Full Route Cache ISR (`export const revalidate = 60`) in `frontend/src/app/(public)/layout.tsx` (enforced by `npm run check:isr-manifest`) to shield the shared-hosting Laravel backend from per-request traffic spikes. Per-request nonces require dynamic rendering (`force-dynamic`) because static/ISR cached HTML cannot match a fresh per-request nonce header.

## Decision

Adopt a **Tiered Nonce CSP** in production:

1. **Strict per-request cryptographic nonce CSP (zero `'unsafe-inline'`)** on all credentialed and dynamic surfaces:
   - All CMS routes (`/cms`, `/cms/*`) rendered dynamically via `export const dynamic = "force-dynamic"` in `frontend/src/app/cms/layout.tsx`.
   - All intentionally dynamic public and system routes: `/maintenance`, `/maintenance/*`, `/pencarian`, `/pencarian/*`, `/jadwal-sidang`, `/jadwal-sidang/*`, `/preview/posts/*`, `/preview/pages/*`.
   - Authoritative maintenance rewrites in `frontend/src/proxy.ts`.
   For these routes, `proxy.ts` generates a 128-bit cryptographic nonce (`crypto.getRandomValues`), passes `content-security-policy` and `x-nonce` on the forwarded request so Next.js stamps `nonce="<value>"` onto emitted inline `<script>` elements, and emits `script-src 'self' 'nonce-<value>' 'strict-dynamic'` (plus `https://cdn.gtranslate.net` only on translation-eligible dynamic public routes such as `/pencarian` and `/jadwal-sidang`).
2. **Preserve 60s/30s Full Route Cache ISR** on unauthenticated static public routes (`/`, `/berita`, `/artikel`, `/status`, etc.) with static `next.config.ts` CSP headers (`'unsafe-inline'` retained only on these unauthenticated ISR routes).

## Consequences

- The credentialed CMS origin (`/cms/*`), draft previews (`/preview/*`), and dynamic public/system routes gain full nonce-based script execution defense-in-depth with zero `'unsafe-inline'`.
- Unauthenticated static public routes retain Full Route Cache ISR stability on cPanel LVE hosting and continue to pass `npm run check:isr-manifest`.
- HTML sanitization (`mews/purifier` on backend, `sanitizeHtml` and `safeRemoteUrl` on frontend) remains the primary XSS control on static ISR public pages.

## Re-open Trigger for Static ISR Routes

Revisit static ISR public routes only when either:
- An in-process or Redis-backed data-cache layer replaces Full Route Cache ISR without increasing origin load on cPanel, or
- Next.js ships built-in static subresource-integrity / deterministic script-hash generation compatible with App Router ISR payloads.
