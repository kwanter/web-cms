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

- Frontend: 144 files, 1,425 tests passed; typecheck, ESLint and validation build
  passed after the widget changes.
- Backend before the seeder fix: 1,511 tests and 8,196 assertions passed.
- Seeder regression tests: three failures were observed before the fix, then
  all three passed with seven assertions. Pint and PHPStan passed.
- Full backend suite after the seeder fix: 1,514 tests and 8,203 assertions passed.
- Feed layout browser checks: 1440, 1024, 768, 390 and 320 CSS pixels, paired
  desktop columns and stacked phone panels, no document overflow.
- Supporting-widget browser checks: 1440, 768, 390 and 320 CSS pixels, three
  platform icons, two official-link icons and the total/period grid present,
  no document overflow. Phone screenshot was visually inspected.
- Tests cover favicon failure, internal icons, distinct platform SVGs, zero and
  missing visitor metrics, source ordering and starvation, current labels,
  invalid JSON, unsafe item links, private hosts, redirects and repeated sync.

The original integration test implicitly relied on two default sources and
allowed unmatched HTTP requests. It now explicitly configures its two fixture
sources and rejects stray requests, retaining the original item-count assertion.

## Release boundary

No production database or feed synchronization was performed. Validation output
is not a deployable release artifact. Production migration, synchronization,
release ZIPs and deployment require separate operator actions.
