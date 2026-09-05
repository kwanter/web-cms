/**
 * Single source of truth for embeddable media hosts (audit 2026-09-05 T2).
 * Consumed by the CMS mappers' URL validator (`cms-mappers/shared.ts`), the
 * sanitizer's iframe allowlist (`lib/sanitize-html.ts`), and the CSP
 * frame-src generator (`lib/csp-headers.ts`). A new provider is added
 * exactly once, in exactly this list.
 *
 * Zero imports: this module is loaded by `next.config.ts` at build time.
 */
export const EMBED_HOSTS: ReadonlySet<string> = new Set([
  "www.youtube.com",
  "youtube.com",
  "www.youtube-nocookie.com",
  "youtube-nocookie.com",
  "player.vimeo.com",
]);
