# ADR-003: CSP `script-src 'unsafe-inline'` Re-acceptance

**Date:** 2026-08-21
**Status:** Accepted — re-accepted with re-open trigger.

## Context

AUD-07 (audit-2026-08-09) flagged `unsafe-inline` in `script-src`. Removing it
requires nonce/hash policy and ejecting Next.js inline bootstrap scripts —
moderate, framework-fighting work. Content HTML is sanitized server-side by
`mews/purifier` before storage, and exploiting inline-script execution needs a
separate injection primitive that CSP would only partially mitigate.

## Decision

Re-accept `unsafe-inline` for scripts and styles. All other CSP directives
remain strict (self, pinned fonts/YouTube frames).

**Re-open trigger:** any stored-XSS finding, or a Next.js release making
nonce-based policies first-class for app-router inline scripts.

## Consequences

- No nonce infrastructure to maintain on shared cPanel hosting.
- CSP regresses to defense-in-depth only for script injection; purifier +
  output escaping remain the primary controls.

## Status - 2026-11-26

Partially superseded by `docs/adr-004-csp-nonce.md`: `'unsafe-inline'` has been
removed from all credentialed CMS routes (`/cms/*`) and dynamic public/system
routes (`/maintenance*`, `/pencarian*`, `/jadwal-sidang*`, `/preview/posts/*`,
`/preview/pages/*`) via per-request cryptographic nonce CSP (`'nonce-<value>' 'strict-dynamic'`).
`'unsafe-inline'` remains scoped strictly to unauthenticated static ISR public
routes to preserve 60s/30s Full Route Cache on cPanel shared hosting.
