# Judicial feed grid

## Approved scope

Replace the homepage feed list with three two-column rows, in this order:

1. Supreme Court news and Badilum news.
2. Supreme Court announcements and Badilum announcements.
3. High Court news and High Court announcements.

Stack columns on narrow screens. Remove the duplicate MA/Badilum homepage
sidebar widget. Preserve all source labels and URLs as editable CMS settings.
The High Court initially uses PT Samarinda; names must not be hard-coded in the
public component. Feed order comes from the configured source order.

## Source verification

MA news: `https://rss.pt-yogyakarta.go.id/?mari`, HTTP 200 RSS, 10 items.
MA announcements: existing `https://rss.pt-yogyakarta.go.id/?maripengumuman`.
Badilum news: `https://badilum.mahkamahagung.go.id/berita/berita-kegiatan.html?format=feed&type=rss`, HTTP 200 RSS, 10 items.
Badilum announcements: existing `https://rss.pt-yogyakarta.go.id/?badilumpengumuman`.

PT Samarinda's category RSS URLs redirect to HTML. The operator explicitly
approved its public WordPress JSON API instead. The official category API
confirms news category 3 and announcements category 4. Store only external
integration items, never local CMS posts. Keep the SSRF and no-redirect guards.

## Tracer slices

1. RED: tests for configured group order/empty groups/sidebar omission, editable
   feed labels and URLs, per-source homepage limits, JSON ingestion safety and
   idempotent initialization. GREEN: minimum changes through existing seams.
2. Initialize missing source defaults without replacing custom URLs or names.
   Load five entries per configured feed, applying current labels on reads.
3. Add CMS source editing to the existing RSS page. Preserve custom entries and
   order. Refuse duplicate/blank labels and invalid source URLs on save.
4. Verify focused and full frontend/backend suites, lint, typecheck, static
   analysis, build, responsive browser layout and final diff. Update docs and
   graph. Remove this plan only after every step is verified.

## Boundaries

No production synchronization, database mutation, deployment, push or ZIP build.
No invented source items, fallback posts, or changes to the public wire shape.
