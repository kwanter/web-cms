---
post_title: Public render cost implementation plan
author1: Engineering
post_slug: public-render-cost
microsoft_alias: null
featured_image: null
categories: [engineering]
tags: [performance, public, tdd]
ai_note: AI-assisted analysis of local release artifacts
summary: Reduce redundant work on public requests without changing content.
post_date: 2026-12-14
status: Implemented and verified locally
base: d77a0ec0
---

# Public render cost implementation plan

**Goal:** Reduce visitor wait time, CPU, peak resident memory, stored bytes
and transferred bytes. Evaluate 100x speed and 99.9% savings separately per
workload and at the application level. Neither is a promised result.

**Architecture:** Keep the signed Laravel API, public Next data cache and ISR.
Reuse existing section mappers and narrow what reaches each client component.
Do not change visible content, freshness policy, preview access or failures.

**Stack:** Next.js 16.4.6, React 19.3.1, Node 26.14.0, Vitest 5.1.1.
Implemented in vertical slices on `feature/public-render-cost`.

## Evidence before implementation

Local replay on macOS arm64, Asia/Makassar. The saved December 10 release
in `frontend/.next/` is not a live traffic trace. The local SQLite database
has 11 posts, 13 visitor events and no gallery items. Do not extrapolate a
traffic mix or production capacity from those rows.

- `build-ledger.ndjson`: nine successful signed attempts. Four overlapping
  chrome reads took 2,543 to 2,605 ms each; two overlapping homepage reads
  took 3,185 and 3,282 ms. These durations are not additive. A per-process
  memo cannot deduplicate separate build workers.
- `cache/fetch-cache/`: parse each entry's `data.body` as JSON. The homepage
  body is 182,855 bytes (SHA-256 prefix `bc1bcbb67649e6b3`), with 18 topic
  posts, eight service links, 30 RSS items and 15 videos. Chrome is 12,426
  bytes. Both have identical settings. These are stored JSON bytes, not
  measured bytes on the wire.
- `server/app/index.html` is 245,270 bytes (51,102 gzip). The seven
  `index.*` files including segments total 599,777 logical bytes. All 22
  distinct long text markers sampled from RSS summaries occur in HTML script
  data, the RSC response and two RSC segments, not in visible markup.
- The home and applications HTML each reference 22 distinct modern scripts,
  930,118 raw bytes or 293,156 summed gzip bytes. The 404 manifest also
  references gallery, article and statistics screens. This is a bundling
  lead, not a browser network trace.

### Existing mapper comparison, not an application change

Use the same parsed homepage in both processes. Compare `mapHomeScreenData`
with `mapHeroSection` using `applicationSlideLimit: "all"`. Check equal
`heroImage` and `applicationSlides`, including all eight links. Their combined
JSON fingerprint matched in all ten processes. Run five fresh processes per
mapper in alternating order, one equality sample, 25 warmups, explicit GC,
then 250 calls. Report medians of process results. Use `hrtime.bigint`,
`process.cpuUsage` and macOS `/usr/bin/time -l` for lifetime peak RSS.

| Metric | Full mapper | Hero mapper |
| --- | ---: | ---: |
| Median time per call | 2,576.583 us | 22.083 us |
| p95 time per call | 5,985.084 us | 47.083 us |
| Mean CPU per call | 2,887.216 us | 44.504 us |
| Peak RSS, whole benchmark process | 576.94 MiB | 82.28 MiB |

Including JSON parsing, survey mapping, link validation and visitor stats,
median time was 2.978 ms versus 0.352 ms over three 80-call runs per variant.
The complete frame and survey outputs matched. Both cases exclude network,
post and feed reads, React rendering, hydration and browser work.

A separate in-memory projection keeping only RSS title, metadata and link
reduced homepage view-model JSON from 100,926 to 53,149 bytes. Gzip fell
from 26,667 to 12,702 bytes with property order preserved. This is not a
measurement of rebuilt HTML, total storage or actual network savings.

## Acceptance and execution

Paths below are relative to `frontend/`. No new packages, schema changes,
production requests, config edits, API shape changes or release uploads.
Keep existing assertions and all quality gates. The proposed scope touches
shared mappers, so run the complete frontend suite after focused tests.

### 1. Article frame and date formatting

- [x] Capture a repeatable baseline with an opt-in local replay in
  `scripts/bench-public-render.mjs` using the same saved input for both
  revisions. Print hashes, p50, p95, CPU, peak RSS and byte counts only.
  Never commit raw CMS data. Compare frame-only and parse-inclusive cases.
- [x] In `src/app/(public)/_shared/create-post-detail-page.test.tsx` add a
  detail with eight links, valid surveys and an unrelated RSS section that
  throws if read. Expect the eight links, banner and sidebar. Confirm the
  existing full mapper fails. Cover null homepage and missing post too.
- [x] In `src/app/(public)/_shared/create-post-detail-page.tsx` use the
  existing hero mapper with all links. Keep survey mapping, validated links,
  post metadata and error handling. Re-run the test and replay.
- [x] One full mapping constructed 66 date formatters. In
  `src/lib/cms-mappers/shared.test.ts` verify repeated Indonesian dates,
  missing dates and timezone boundaries, plus a bounded constructor count.
  Confirm excess constructions before reusing one formatter in
  `src/lib/cms-mappers/shared.ts`. Retain current locale and timezone rules.
  Re-measure the full homepage independently of the article optimization.

### 2. Homepage transfer and storage

- [x] In `src/lib/cms-mappers/home-sections.test.ts` supply a distinctive
  long RSS summary. Assert it is absent from serialized home props but
  the title, safe URL and source/date remain. Retain video descriptions.
  Verify the new assertion fails before changing the mapper.
- [x] In `src/lib/cms-mappers/home-sections.ts` omit only the unused RSS
  description. Keep the backend response intact. Verify grouping, unsafe
  link filtering, empty states and duplicates with
  `src/components/public/home-screen.test.tsx`. Compare HTML, RSC, segments
  and gzip separately after building with identical data.

### 3. Repeated gallery reads

- [x] In `src/lib/cms-cache.test.ts` demonstrate repeat calls reach the
  transport. Check tab isolation, empty results, failures and invalidation.
  Use `src/lib/cms-client.test.ts` for loopback signed query verification.
- [x] In `src/lib/cms-client.ts` reuse `cachedPublicRead` only for public
  page one, keyed by normalized gallery type. This bounds new entries to
  three. Leave deeper pages, previews and searches alone. Verify the
  30-second tag, publish invalidation and no caching of failed responses.
  Keep pagination redirects in `src/app/(public)/galeri/page.test.tsx`.
- [x] Compare cold and warm reads, each tab and the first read after a
  purge. Count upstream requests and bytes as well as added cache storage.
  Do not infer production hit rates from a repeated local request.

### 4. Route JavaScript experiment

- [x] Record per-route script sets on a clean webpack baseline. Check
  `src/app/not-found.tsx` and `src/app/(public)/not-found.tsx` first:
  both import the full screen barrel. Add a build-output check to the
  replay that flags unrelated screens on the 404 route.
- [x] Trial direct imports from `src/components/public/not-found-screen.tsx`
  in both boundaries. Then measure direct imports in
  `src/app/(public)/page.tsx` and `src/components/jadwal-sidang-widget.tsx`
  from `src/components/public/home-screen.tsx` and
  `src/components/public/schedule-card-list.tsx` respectively. Keep only
  measured wins without changed rendering or broken error navigation.

## Verification and stopping rule

The existing build passed budget, ISR inventory, client-boundary and secret
checks with production-mode environment loading. The baseline focused run
passed 90 tests in nine files. See the paired results below.

Run focused checks from `frontend/` after each slice:

```bash
npm test -- --no-cache create-post-detail-page.test.tsx \
  create-post-listing-page.test.tsx cms-mappers/home-sections.test.ts \
  cms-mappers/shared.test.ts cms-cache.test.ts galeri/page.test.tsx \
  home-screen.test.tsx cms-client.test.ts api/revalidate/route.test.ts
npm run typecheck && npm run lint && npm test
```

Preserve the original release artifacts. Use isolated output directories
for before and after builds. Run `npm run build:validation` for compilation,
not for claims about live payloads. Check `npm run check:client-boundary`,
`npm run check:isr-manifest`, `npm run budget:status` and the secret scan
with the matching environment. Compare local production-mode HTTP replays
with identical content, compression, worker count and cold/warm state.

Track p50 and p95 elapsed time, CPU per request, process peak RSS, logical
artifact and cache bytes, and compressed transfer bytes. Use five paired
runs per revision. Keep deterministic data and request-count assertions
in tests, not timing thresholds. Reject output drift or regressions outside
run-to-run variation. Stop after two successive trials improve no primary
metric by at least 5% beyond noise. Report unsupported metrics separately.

Before weighting results across the whole site, obtain representative
anonymized route counts, cache hit rates and server resource samples.
Do not turn isolated speedups into whole-site claims.

## Measured results after implementation

These are local comparisons, not a forecast for production. The old code
is from `d77a0ec0`. No live backend, CDN or browser timing was measured.
The saved release remained untouched. Validation builds used separate
output and were not used to claim speedups.

### Mapper replay

Use the same script on both revisions, the same saved homepage fetch-cache
file, and a fresh process per command. Run from `frontend/`. Set `ENTRY` to
the absolute path of the homepage entry. Node 22.18+ or 24+ runs the
TypeScript imports without a flag. Compare the input hashes first.
On the baseline use `full` and `full-json`. On the candidate use `hero` and
`hero-json`. Use `home` on both. The 404 check requires a webpack build.

```bash
node --expose-gc scripts/bench-public-render.mjs full "$ENTRY"
node --expose-gc scripts/bench-public-render.mjs hero "$ENTRY"
node --expose-gc scripts/bench-public-render.mjs full-json "$ENTRY"
node --expose-gc scripts/bench-public-render.mjs hero-json "$ENTRY"
node --expose-gc scripts/bench-public-render.mjs home "$ENTRY"
node scripts/bench-public-render.mjs check-404 .next
```

Medians of five paired processes per case, alternating order. Each process
ran 25 warmups and 250 timed iterations. Both article output hashes matched.
Only the homepage projection intentionally changed. Peak RSS is the process
high-water mark from Node, not heap use per request.

| Work (before / after) | p50 us | p95 us | CPU us/call | Peak RSS KiB |
| --- | ---: | ---: | ---: | ---: |
| Article frame | 2414 / 18.4 | 2715 / 30 | 2531 / 30 | 594000 / 81920 |
| JSON and sidebar | 2747 / 319 | 3048 / 415 | 2878 / 346 | 594592 / 86240 |
| Homepage | 2412 / 251 | 2725 / 350 | 2539 / 331 | 593968 / 93600 |

The 131x result applies only to frame mapping. The combined article case
improved 8.6x. Reusing the date formatter alone preserved the full homepage
hash. Omitting unused RSS summaries then reduced serialized home props
from 100,926 to 53,149 bytes (26,667 to 12,702 gzip).

### Standalone HTTP replay

The local signed stub served saved homepage and chrome data. Post responses
used a saved topic post, not distinct production articles. Gallery fixtures
used one saved gallery item and an empty video tab. After invalidation,
updated titles verified that cached results did not outlive a publish.

Five pairs of standalone servers served sequential gzip requests on
loopback. Each page case used a priming request and 25 timed requests per
server. Fresh slugs exercise on-demand rendering. The table reports medians
of run percentiles, not percentiles of production traffic. CPU covers the
Next server only. Script-stripped body hashes matched on the compared pages.

| Request (before / after) | p50 ms | p95 ms | CPU ms/request | Gzip bytes |
| --- | ---: | ---: | ---: | ---: |
| Warm homepage | 7.45 / 5.33 | 10.06 / 6.54 | 8.82 / 6.74 | 51164 / 36440 |
| Warm article | 3.88 / 3.23 | 5.08 / 3.64 | 4.19 / 3.46 | 21788 / 21871 |
| Fresh slug | 17.27 / 14.43 | 22.81 / 18.97 | 27.29 / 23.98 | 21816 / 21904 |

Median process peak after the three cases: 297,168 versus 238,000 KiB.
Warm article timings varied across processes. Do not project them onto
requests that hit the CDN or wait for a remote API.

For gallery, each of five pairs ran five batches of 30 requests, cycling
through all, photo and video after purging. All three first reads per batch
reached the upstream. Across 750 requests, gallery origin reads fell from
750 to 75 and upstream JSON body bytes from 286,250 to 28,625. Three new
cache entries cost 1,609 bytes for this dataset. Median batch p50 changed
from 5.11 to 4.92 ms and p95 from 6.60 to 6.25 ms. This is chiefly an
upstream saving. It does not reduce gallery content sent to visitors.

### Webpack output and iteration

| Bytes, identical data | Before | After |
| --- | ---: | ---: |
| Homepage HTML | 244930 | 195516 |
| Homepage RSC | 117640 | 69320 |
| Homepage segments | 235523 | 138508 |
| Homepage files including metadata | 598867 | 404118 |
| Homepage initial JS, summed gzip | 293160 | 215573 |
| 404 initial JS, summed gzip | 282979 | 149824 |
| Status initial JS, summed gzip | 294797 | 171291 |
| Applications initial JS, summed gzip | 293160 | 293293 |
| All static files, uncompressed | 4203350 | 4206300 |

Changing the two 404 imports alone left the gallery in the bundle. Adding
the direct home and schedule imports separated it. Keeping the old schedule
import cost about 78 KB of compressed homepage JS. Two further trials with
only one direct 404 import each did not improve any primary metric by 5%.
Stop here. Total static storage rose by 2,950 bytes and warm article HTML
rose by 83 compressed bytes. Asset sizes exclude request headers, images,
fonts and browser caching.

### Validation

- 99 focused tests and 1,902 tests in 185 frontend files passed.
- Typecheck, lint, validation build, signed local webpack build, client
  boundary, ISR inventory, build budget, secret scan and 404 check passed.
- Six local Postman requests passed 12 assertions covering gallery tabs,
  repeated reads, the publish refresh and the 404 response.
- No site-wide 100x speedup or 99.9% resource reduction was established.
