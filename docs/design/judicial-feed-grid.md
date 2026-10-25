# Judicial feeds and supporting widgets

## Approved presentation

The homepage displays configured judicial sources in a two-column grid:

1. Supreme Court news and Badilum news.
2. Supreme Court announcements and Badilum announcements.
3. High Court news and High Court announcements.

The columns stack below 768 CSS pixels. Feed names and URLs are edited on the
CMS RSS Feed page. The High Court name is not hard-coded in the public widget.
Each configured source receives up to five active stored items. Current labels
apply on reads, so renaming does not require re-synchronizing unchanged URLs.
Changing a URL requires synchronization before new items become available.
Removed sources do not contribute homepage items. Empty panels remain honest.

Duplicate MA/Badilum RSS widgets are removed from home and detail sidebars.
Official links now use a left-hand website favicon, or the court emblem for
internal destinations. Failed images fall back to a neutral link icon. Favicons
load from the destination origin with no referrer, not a third-party icon API.
Social links reuse the platform SVGs already used by the header. Visitor totals
are prominent above a two-by-two period grid; real zero remains zero and missing
data remains explicitly unavailable. No fabricated trends are displayed.

The Layanan & Informasi service grid removes the visible "open in new tab" note
while retaining it for assistive technology. Each tile uses its configured CMS
banner as a full-bleed background with a dark vertical gradient for readable
labels. The configured CMS icon is shown separately when present. A missing
asset creates no placeholder; a failed asset is hidden without disabling the
service link. Per-tile error handling is isolated in the client-only
`components/public/service-tile.tsx`; shared public-frame markup remains a
Server Component.

The sidebar `Jam Layanan` card separates **Jam Kerja Pengadilan** from **Jam
Layanan PTSP**. Four settings (`court_work_hours_mon_thu`,
`court_break_hours_mon_thu`, `court_work_hours_fri`,
`court_break_hours_fri`) are editable under CMS Settings, Contact. A data-only
migration initializes them as empty public values without touching existing
PTSP values. Empty court schedules show `Belum dikonfigurasi`; no schedule is
inferred from PTSP.

## Integration and initialization

The existing ordered `rss_sources` setting remains the source of truth. The
data-only migration `2026_10_25_000002_expand_judicial_feed_sources` adds the
missing defaults and preserves custom source URLs, names and extra sources.
Known legacy announcement labels are made explicit only for their original
default URLs. No table structure changes are introduced.

`DatabaseSeeder` uses create-only initialization for `rss_sources`. Existing
values, including intentionally empty maps, are never overwritten. If the row
is absent, six defaults are initialized in the approved order. This exception
does not change the seeder's behavior for unrelated settings.

PT Samarinda's category RSS URLs redirect to HTML. The operator approved the
official public WordPress posts API instead, with category 3 for news and 4 for
announcements. Both endpoints returned HTTP 200 JSON without redirects during
verification. MA news and announcement feeds and the Badilum news and
announcement feeds also returned HTTP 200 RSS.

WordPress responses pass through the existing SSRF-protected, no-redirect
integration transport. Rows are validated before transactional persistence into
`rss_items`, never into CMS posts. Titles and summaries become plain text;
unsafe item links fall back to the validated configured source URL. The public
homepage continues to expose one flat `integrations.rss_items` array.

## Verification

- Frontend after all presentation changes: 145 files, 1,432 tests passed;
  typecheck, ESLint and validation build passed.
- Backend before the seeder fix: 1,511 tests and 8,196 assertions passed.
- Seeder regression tests: three failures were observed before the fix, then
  all three passed with seven assertions. Pint and PHPStan passed.
- Full backend suite after the seeder and court-hours changes: 1,516 tests and
  8,209 assertions passed; Pint and PHPStan passed.
- Feed layout browser checks: 1440, 1024, 768, 390 and 320 CSS pixels, paired
  desktop columns and stacked phone panels, no document overflow.
- Supporting-widget browser checks: 1440, 768, 390 and 320 CSS pixels, three
  platform icons, two official-link icons and the total/period grid present,
  no document overflow. Phone screenshot was visually inspected.
- Tests cover favicon failure, internal icons, distinct platform SVGs, zero and
  missing visitor metrics, source ordering and starvation, current labels,
  invalid JSON, unsafe item links, private hosts, redirects and repeated sync.
- Service-tile tests cover configured and absent images/icons, screen-reader-only
  new-tab notes, unsafe asset schemes and failed-image fallback. Browser checks
  at 1440, 768, 390 and 320 CSS pixels found no horizontal overflow.
- Court-hours tests cover separately editable court hours and breaks, PTSP-value
  preservation and empty-setting migration.

The original integration test implicitly relied on two default sources and
allowed unmatched HTTP requests. It now explicitly configures its two fixture
sources and rejects stray requests, retaining the original item-count assertion.

## Release boundary

No production database or feed synchronization was performed. Validation output
is not a deployable release artifact. Production migration, synchronization,
release ZIPs and deployment require separate operator actions.
