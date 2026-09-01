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

## Status — 2026-09-01

Re-open trigger met: stored-XSS findings in RSS `link_url` and staff-authored
URLs (security audit 2026-09-01). Injection paths closed under
plan-security-remediation-2026-09-01 (URL validation at ingest and render;
`base-uri`, `form-action`, `object-src` added to the CSP). `unsafe-inline`
remains in place pending ADR-004 (nonce-based CSP).
