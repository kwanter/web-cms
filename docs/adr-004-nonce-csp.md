# ADR-004: Nonce-based CSP (Deferred)

**Date:** 2026-09-10
**Status:** Proposed — parked. No implementation scheduled; requires an explicit
operator decision to activate.

## Context

ADR-003 re-accepted `script-src 'unsafe-inline'` (2026-08-21) with a re-open
trigger: any stored-XSS finding, or Next.js making nonce policies first-class
for app-router inline scripts. The trigger was met on 2026-09-01 (stored-XSS
findings in RSS `link_url` and staff-authored URLs). The injection paths were
closed at ingest and render by plan-security-remediation-2026-09-01 (URL
validation, `base-uri`/`form-action`/`object-src` added to the CSP), and
ADR-003's status note deferred the nonce question to this ADR. The
2026-09-05 delta audit (docs/audit-2026-09-05/) ranked nonce CSP as not
worth doing now.

## Decision

Keep `unsafe-inline` for scripts and styles. Adopting a nonce policy is
**deferred**, not rejected: revisit on the triggers below.

What a nonce policy would require (the cost that motivates the deferral):

- Per-request nonce generation in Next.js middleware and threading it through
  every app-router boundary — the static `headers()` config in
  `next.config.ts` cannot express request-dynamic CSP values.
- Fencing or ejecting Next's own inline bootstrap scripts (framework-fighting
  on Next 16), plus every inline `<style>` the design system emits —
  `style-src` is also `unsafe-inline` today.
- No CDN/edge header rewriting on shared cPanel hosting: all CSP plumbing
  must live in the Node app itself.

Purifier (`mews/purifier`) at ingest plus the 2026-09-01 URL validation and
output escaping remain the primary XSS controls.

## Re-open triggers

Same as ADR-003, made concrete:

- A stored-XSS finding that survives the current purifier + URL validation
  stack (i.e. CSP would be load-bearing, not defense-in-depth).
- A Next.js release making nonce-based policies first-class for app-router
  inline scripts and styles (at which point the cost above collapses).

Until either fires, this stays parked. `docs/INDEX.md` links this ADR so
ADR-003's "pending ADR-004" reference resolves.
