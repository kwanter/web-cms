# Plan: Fix Visitor Counter

## Goal

Make public visitor counter reliable end-to-end:

- public page load records visitor event once per browser session/page intent;
- homepage/footer stats show current counts, not stale/zero data;
- counts are stable across DB engines and cPanel cron constraints;
- bot/admin/noisy traffic is filtered enough for public display;
- behavior is covered by backend + frontend tests.

## Current context / findings

Repo: `/Users/macbook/Developer/php/web-cms`

Relevant current files:

- Backend route: `backend/routes/api.php`
  - `POST /api/v1/public/visitors` -> `VisitorController@store`
  - route has `throttle:10,1` and also public HMAC middleware via group.
- Backend controller: `backend/app/Http/Controllers/Api/V1/Public/VisitorController.php`
  - creates `visitor_events` row.
  - `session_hash = sha256(ip|userAgent|Str::limit(path, 50))`.
  - same visitor on different pages counts as different unique visitor because path participates in hash.
- Rollup command: `backend/app/Console/Commands/RollupVisitorStats.php`
  - aggregates distinct `session_hash` into `visitor_stats`.
  - scheduled hourly in `backend/bootstrap/app.php`.
- Homepage payload: `backend/app/Support/HomepagePayload.php`
  - reads only `visitor_stats`, cached under `homepage:payload` for 55 seconds.
  - no live overlay from raw `visitor_events`, so footer can stay stale until hourly rollup + cache expiry.
- Frontend tracker: `frontend/src/components/visitor-tracker.tsx`
  - client component posts to `/api/visitors` on path/search changes.
  - logs console error on failure.
- Next proxy: `frontend/src/app/api/visitors/route.ts`
  - calls `trackVisitor()` from `frontend/src/lib/cms-client.ts`.
- Footer display: `frontend/src/components/public-chrome.tsx`
  - label says `Minggu lalu`, but backend `week` means current week. Label likely wrong.
- Existing tests:
  - `backend/tests/Feature/VisitorRollupCommandTest.php`
  - `backend/tests/Feature/VisitorPurgeCommandTest.php`
  - public rate-limit coverage in `backend/tests/Feature/PublicApiTest.php`

Current working tree also has unrelated/pending files:

- `.atlas/atlas.db-shm`
- `.atlas/atlas.db-wal`
- backend updater/migration fixes from previous task
- `backend/database/seeders/DatabaseSeeder.php`

Do not overwrite unrelated changes.

## Root-cause hypothesis

Primary likely bugs:

1. `session_hash` includes `path` -> one real visitor browsing multiple pages inflates `today/week/month/total`.
2. Public displayed stats depend on hourly rollup -> newly recorded visits do not appear immediately, making counter look broken.
3. Homepage payload cache can keep old `visitor_stats` after tracking.
4. `visitor_stats` unique index with nullable `date` may not enforce one `total` row consistently on MySQL because `NULL` in unique keys can duplicate.
5. Frontend tracker may double-track in React StrictMode/dev or during rapid route/search changes unless session-scoped de-dupe is persistent beyond component remount.
6. Footer text `Minggu lalu` misrepresents current-week count.

## Proposed approach

Fix from source outward, TDD-first:

- Backend: define visitor identity independent from path; store events per page but count unique visitors by stable visitor/session hash.
- Backend: update visible stats using live calculation or immediate stat refresh after each event, avoiding hourly-only freshness.
- Backend: keep hourly rollup for correctness/backfill, but homepage should not look stale after visitor track.
- Frontend: add browser session de-dupe with `sessionStorage` so one visitor counts once per session while still allowing optional page analytics later.
- Frontend: make proxy non-noisy; no public console spam for expected tracking failure/rate limit.
- Tests: cover the exact failure mode before implementing.

## Step-by-step execution plan

### 0. Safety / baseline

1. Confirm repo + status:
   - `pwd`
   - `git rev-parse --show-toplevel`
   - `git status --short`
2. Review existing pending diffs before editing:
   - `git diff -- backend/app/Http/Controllers/Api/V1/Admin/SystemUpdateController.php ...`
   - `git diff -- backend/database/seeders/DatabaseSeeder.php`
3. Run targeted current visitor tests to establish baseline:
   - `cd backend && php artisan test --filter='VisitorRollupCommandTest|VisitorPurgeCommandTest|PublicApiTest'`

### 1. Backend RED tests

Add/extend tests before production code:

1. `backend/tests/Feature/VisitorTrackingTest.php` or extend `PublicApiTest` with focused cases:
   - same IP + same UA + different paths -> creates events, but rollup counts 1 unique visitor.
   - different IP or UA -> counts separately.
   - valid tracking request clears/updates visible homepage stats expectation.
   - suspicious/bot UA ignored if implemented.
2. Extend `VisitorRollupCommandTest`:
   - multiple events same visitor different paths -> daily/weekly/monthly/total count = 1.
   - no duplicate total rows after running `visitors:rollup` twice.
3. Run RED:
   - `cd backend && php artisan test --filter='VisitorTrackingTest|VisitorRollupCommandTest'`
   - Expected: at least same-visitor/different-path test fails with current code.

### 2. Backend implementation

Likely files to change:

- `backend/app/Http/Controllers/Api/V1/Public/VisitorController.php`
- `backend/app/Console/Commands/RollupVisitorStats.php`
- `backend/app/Support/HomepagePayload.php`
- possibly new service: `backend/app/Support/Visitors/VisitorStatsService.php`
- possibly migration: `backend/database/migrations/*_normalize_visitor_stats_unique_total.php`

Implementation details:

1. Extract visitor identity calculation to service/helper:
   - stable identity = normalized IP + normalized UA + maybe daily/session salt.
   - remove `path` from `session_hash`.
   - preserve path in `visitor_events.path` for page analytics.
2. Optional bot/noise filter:
   - ignore empty UA? maybe allow.
   - ignore obvious bots: `bot`, `crawler`, `spider`, `slurp`, `curl`, `wget`, `python-requests`, `uptime`, `monitor`.
   - Return `202 { status: 'ignored' }` to avoid frontend retries/errors.
3. Fresh stats strategy:
   - Preferred: central `VisitorStatsService::snapshot()` computes current counts from `visitor_events` live and falls back to `visitor_stats` only if needed.
   - Or after store, call a lightweight current-day/week/month/total upsert and `Cache::forget('homepage:payload')`.
   - Avoid expensive full-table distinct on every page view if traffic may grow; use cache with short TTL or incremental upsert if needed.
4. Fix total uniqueness:
   - If keeping nullable `date`, use `updateOrCreate(['date' => null, 'type' => 'total'])` is app-level okay but DB unique not guaranteed in MySQL.
   - Safer: migration to add generated/sentinel key is overkill; simpler service cleanup before total upsert: delete duplicate `total` rows keeping latest, then update first.
   - For now, test no duplicate after repeated command.
5. Cache invalidation:
   - `VisitorController@store` should `Cache::forget('homepage:payload')` if homepage still uses cached payload.
   - Or `HomepagePayload` visitor stats should be assembled outside the cached body. Cleaner: cache content sections, merge live `visitor_stats` at response time.

### 3. Frontend RED tests

Likely files:

- `frontend/src/components/visitor-tracker.tsx`
- `frontend/src/app/api/visitors/route.ts`
- possible new tests under `frontend/src/components/visitor-tracker.test.tsx` or existing Vitest setup.

Tests to add:

1. `VisitorTracker` posts only once for same session/path, including React remount.
2. Route/search change either:
   - does not increment unique visitor again; or
   - records page event but same session hash backend handles uniqueness.
3. Proxy returns `202` on backend accepted/ignored.
4. Proxy handles backend failure without leaking noisy console errors in production path.

Run RED:

- `cd frontend && bun run test -- visitor-tracker`

### 4. Frontend implementation

1. In `VisitorTracker`:
   - use `sessionStorage` key like `web-cms:visitor-tracked` for once-per-browser-session identity tracking.
   - optional separate `web-cms:visitor-paths` if we still want per-page event tracking; decide based on backend policy.
   - avoid console error for expected failures; maybe `console.debug` only in development.
2. In `/api/visitors/route.ts`:
   - preserve status forwarding if backend returns accepted/ignored.
   - optionally return `204/202` to client with minimal body.
3. In `public-chrome.tsx`:
   - change label `Minggu lalu` -> `Minggu ini` unless product explicitly wants previous week.
   - format numbers with `toLocaleString('id-ID')` if not already.

### 5. Verification

Backend:

- `cd backend && php artisan test --filter='VisitorTrackingTest|VisitorRollupCommandTest|VisitorPurgeCommandTest|PublicApiTest'`
- `cd backend && php artisan test`
- `cd backend && ./vendor/bin/pint --test`
- `cd backend && php artisan route:cache`

Frontend:

- `cd frontend && bun run test -- visitor-tracker`
- `cd frontend && bun run test -- cms-mappers`
- `cd frontend && bun run lint`
- `cd frontend && bun run build`

Manual/API smoke:

1. Start backend + frontend.
2. Load public page once.
3. Check DB:
   - `visitor_events` has one new row.
   - `visitor_stats`/homepage stats reflect expected current values.
4. Navigate to another page in same session.
5. Confirm total unique visitor not inflated.
6. Confirm footer count label + value update after refresh/cache expiry.

### 6. Skill/memory update after execution

After successful fix:

- Add `web-cms-codebase` reference: `references/visitor-counter.md` with exact architecture, pitfalls, tests, cPanel cron/cache notes.
- Patch `web-cms-codebase` SKILL.md session references to include it.
- Log Atlas decision for changed files.
- Save durable memory only if it is stable and useful beyond this week.

## Files likely to change

Backend:

- `backend/app/Http/Controllers/Api/V1/Public/VisitorController.php`
- `backend/app/Console/Commands/RollupVisitorStats.php`
- `backend/app/Support/HomepagePayload.php`
- `backend/tests/Feature/VisitorRollupCommandTest.php`
- new: `backend/tests/Feature/VisitorTrackingTest.php`
- possible new: `backend/app/Support/Visitors/VisitorStatsService.php`
- possible migration if schema-level fix needed.

Frontend:

- `frontend/src/components/visitor-tracker.tsx`
- `frontend/src/app/api/visitors/route.ts`
- `frontend/src/components/public-chrome.tsx`
- possible new: `frontend/src/components/visitor-tracker.test.tsx`

Skill docs after fix:

- `~/.hermes/skills/software-development/web-cms-codebase/references/visitor-counter.md`
- `~/.hermes/skills/software-development/web-cms-codebase/SKILL.md`

## Risks / tradeoffs

- Counting unique visitors is a product definition choice: unique per session/day vs per browser session vs per IP+UA. Current plan uses stable IP+UA/session-ish identity; exact semantics can be adjusted.
- Live distinct counts can be expensive if traffic grows. If needed, use immediate incremental stats + scheduled reconciliation.
- IP hashing with proxies depends on correct `TRUSTED_PROXIES`; cPanel/proxy config must be correct or all visitors can share same proxy IP.
- Next dev React StrictMode can double-run effects; sessionStorage de-dupe avoids false local debugging noise.
- Public API HMAC must remain intact; frontend should keep using Next proxy + `cms-client` signer.
- Do not change public read rate limit broadly; visitor endpoint should stay strict enough to prevent spam.

## Open questions

1. Desired semantics: count one visitor per browser session, per day, or lifetime unique IP+UA?
2. Should bots/crawlers be excluded from public stats? Recommended: yes, obvious bots only.
3. Should each page navigation store an event for analytics while unique counter remains one? Recommended: yes.

## Proposed default if approved

Proceed with:

- unique visitor count = unique `session_hash` from IP + UA, no path;
- keep event per page view;
- show current week label as `Minggu ini`;
- clear homepage cache after accepted visitor event;
- add service if needed to avoid duplicated count logic;
- TDD-first, no broad refactor.
