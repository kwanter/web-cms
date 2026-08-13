# Plan: Architecture Remediation Round 3 — 2026-08-13

## Objective

Resolve two live bugs (P0), then address the highest-impact structural debt
identified in the architecture review. This plan consolidates and supersedes
the remaining (un-executed) items from the prior three plan files:

- `plan-audit-remediation-2026-08-13.md` — C1, H1 never applied to working tree
- `plan-architecture-improvements-2026-08-13.md` — A1–A6 all pending
- `plan-architecture-remediation-round2-2026-08-13.md` — F1–F5 done, F6 deferred

Items already completed in prior rounds (F1 namespace consolidation, F2 menus
decomposition, F3 factories, F4 contract-test expansion, F5 frontend test
seeding) are NOT repeated here.

## Affected Areas

| ID | Severity | Area | Effort |
|----|----------|------|--------|
| P0-1 | Critical (data loss) | `backend/app/Models/Post.php` `$fillable` | 5 min |
| P0-2 | Critical (disk mismatch) | `backend/app/Http/Controllers/.../GalleryController.php` | 1 hr |
| P1-1 | High (N+1 + cache bypass) | `backend/app/Support/HomepagePayload.php` → `HomepageService` | 2 hrs |
| P1-2 | High (pattern violation) | `backend/app/Http/Controllers/.../StatusController.php` → `HealthCheckService` | 1.5 hrs |
| P2-1 | Medium (god pages) | 5 frontend dashboard pages | 12 hrs total |
| P2-2 | Medium (test coverage) | Frontend hooks/helpers after P2-1 | 10 hrs total |
| P3-1 | Low (type drift risk) | 3 contract tests | 3 hrs |
| P3-2 | Decision only | Updater ADR-001 — force operator decision | 0 hrs code |

---

## Steps

### P0-1 — Add `author_id` to `Post::$fillable`

**Problem:** `PostController::store()` sets `$validated['author_id'] =
$request->user()->id`, but `author_id` is absent from `Post::$fillable`.
`Post::query()->create($validated)` silently drops it. Every new post has a
null author. The `author()` relation and `PostResource` report null.

**File:** `backend/app/Models/Post.php`

**Change:** Add `'author_id'` to the `$fillable` array (after `'slug'`).

**Test:** Add assertion to `PostCrudTest` (or nearest existing post test)
verifying `author_id` is set to the authenticated user after store.

**Verification:** `php artisan test --filter=PostCrud`

---

### P0-2 — Route GalleryController media storage through MediaFileService

**Problem:** `GalleryController` has a private `storeMediaFile()` that
duplicates `MediaFileService` logic and hardcodes
`config('filesystems.default', 'local')`. The convention (per AGENTS.md) is
disk `public`. `UploadController` likely has the same duplication.

**Files:**
- `backend/app/Services/Media/MediaFileService.php` — add `storeFromUpload()`
- `backend/app/Http/Controllers/Api/V1/Admin/GalleryController.php` — replace inline `storeMediaFile` call
- `backend/app/Http/Controllers/Api/V1/Admin/UploadController.php` — replace inline duplication

**Steps:**
1. Add `MediaFileService::storeFromUpload(Request $request, UploadedFile $file, ?string $disk = null): MediaFile`. Default `$disk` to `config('filesystems.default')` (which resolves to `public` in dev/prod).
2. Replace the private `storeMediaFile()` in `GalleryController` with a call to the service.
3. Check `UploadController` for the same pattern; consolidate if present.
4. Add/adjust test asserting `MediaFile->disk` is `'public'` after store.

**Verification:** `php artisan test --filter=Gallery` + `--filter=Upload`

---

### P1-1 — Extract HomepagePayload to HomepageService

**Problem:** `HomepagePayload` is a 160-line static god class querying 12
models. Two specific bugs:

1. **Cache bypass:** Line 91 runs `$payload['visitor_stats'] =
   app(VisitorStatsService::class)->snapshot()` *after* the `Cache::remember`
   block. The visitor-stats snapshot hits the DB on **every homepage request**,
   defeating the 55-minute cache.

2. **5 separate queries for visitor stats:** `storedVisitorStats()` runs 5
   individual `->value('count')` queries (total, today, week, month, year).

3. `latestPosts()` calls `->toArray()` on Eloquent collections, preventing
   further query optimization and losing model behavior.

**Files:**
- `backend/app/Services/HomepageService.php` (new)
- `backend/app/Support/HomepagePayload.php` (delete or thin facade)
- `backend/app/Http/Controllers/Api/V1/Public/HomepageController.php` (update import)
- `backend/app/Http/Controllers/Api/V1/Public/NavigationController.php` (if it references `HomepagePayload::navigation`)

**Steps:**
1. Create `HomepageService` with constructor DI (`VisitorStatsService` injected).
2. Move all logic from `HomepagePayload` verbatim. Convert static methods to instance methods.
3. Move the `snapshot()` call **inside** the `Cache::remember` closure so it's cached too. OR cache the snapshot independently with a short TTL (1–5 min).
4. Consolidate `storedVisitorStats()` into a single query: `SELECT type, date, count FROM visitor_stats WHERE type IN (...) AND date IN (...)` — fetch all 5 values in one round-trip.
5. Replace `->toArray()` in `latestPosts()` with returning the collection or resource-transformed array.
6. Update `HomepageController` to resolve `HomepageService` from the container.
7. Check if `NavigationController` calls `HomepagePayload::navigation` — update if so.
8. Move cache key `'homepage:payload'` to a class constant.

**Risk:** Low — logic moves verbatim. The cache-key inclusion of `snapshot()`
is a behavior change (visitor stats become cached) but that's the intended fix.
**Mitigation:** Give the visitor-stats override a 2-minute independent cache so
stats stay near-real-time without hitting the DB every request.

**Verification:** `php artisan test --filter=Homepage`, PHPStan, Pint.

---

### P1-2 — Extract StatusController to HealthCheckService

**Problem:** `StatusController.php` (227 lines) runs 5 inline infrastructure
checks (DB, cache, queue, disk, deploy info). Breaks the thin-controller
pattern every other controller follows.

**Files:**
- `backend/app/Services/SystemHealth/HealthCheckService.php` (new)
- `backend/app/Http/Controllers/Api/V1/Public/StatusController.php` (shrink to ~20 lines)
- `backend/tests/Unit/Services/SystemHealth/HealthCheckServiceTest.php` (new)

**Steps:**
1. Move `checkDatabase()`, `checkCache()`, `checkQueue()`, `checkDisk()`,
   `appInfo()`, `deployInfo()` to `HealthCheckService` as public methods.
2. Move `CACHE_TTL_SECONDS` constant to the service.
3. Add `HealthCheckService::all(): array` that assembles the full response payload.
4. `StatusController::__invoke` becomes: settings gate → token auth →
   `app(HealthCheckService::class)->all()` → `response()->json(...)`.
5. Write unit test mocking DB/Cache/Queue facades to verify each check
   independently.

**Risk:** None — pure extraction, no behavior change.
**Verification:** `php artisan test --filter=Status`, response shape unchanged.

---

### P2-1 — Decompose 5 remaining god dashboard pages

**Problem:** Five pages at 371–489 lines mix data fetching, mutation state,
form state, and rendering. Template exists from the menus-page decomposition.

**Pattern (repeat per page):**
1. Extract pure helpers (format functions, filters, type maps) to
   `frontend/src/lib/<domain>-utils.ts`.
2. Extract data-fetching + mutation state to
   `frontend/src/hooks/use-<domain>.ts`, following `use-admin-resource.ts`.
3. Page component shrinks to render + event wiring (<200 lines).
4. `bun run typecheck && bun run lint && bun run test`.
5. Browser-verify: CRUD, filter, pagination, mutations on the changed page.

**Order (by lines + business value):**

#### P2-1a — sipp-schedules (460 lines)
- Extract: `formatDateTime` / `formatDate` → `lib/sipp-utils.ts`,
  `SyncStatusCard` → `components/cms/sync-status-card.tsx`,
  sync state → `hooks/use-sipp-sync.ts`.
- **Risk:** Medium — live sync UI with conflict handling.
- **Verify:** Trigger sync, view conflict modal, paginate schedule list.

#### P2-1b — wordpress-import (429 lines)
- Extract: status polling → `hooks/use-wp-import.ts`, format helpers →
  `lib/wordpress-import-utils.ts`.
- **Risk:** Low — admin_it only, well-isolated.
- **Verify:** Dry-run flow, import status polling.

#### P2-1c — collections/[id] (412 lines)
- Extract: media attachment logic → `hooks/use-collection-media.ts`.
- **Risk:** Medium — drag-drop media ordering.
- **Verify:** Add/remove media, reorder, save.

#### P2-1d — statistics (371 lines)
- Extract: period filtering + chart data → `hooks/use-statistics.ts`.
- **Risk:** Low — read-heavy, few mutations.
- **Verify:** Filter by period, create/edit statistic.

#### P2-1e — gallery (371 lines)
- Extract: batch operations + filtering → `hooks/use-gallery-manager.ts`.
- **Risk:** Medium — batch edit, multi-select.
- **Verify:** Batch edit, filter by type, paginate.

**Constraint:** One PR per page decomposition. No backend changes during P2-1.
**Estimated effort:** 2–3 hours per page.

---

### P2-2 — Test extracted hooks and pure helpers

**Problem:** 11% frontend test ratio (31/275). Must follow P2-1 — can't write
meaningful tests for 460-line god components.

**Steps (after each page in P2-1 is decomposed):**
1. Write tests for the extracted `use-*` hook: loading, error, mutation, refresh.
2. Write tests for the pure `*-utils.ts` helpers: format functions, edge cases.
3. Expand `use-admin-resource.test.ts` to cover error/refresh paths.

**Priority targets (in order):**
- `hooks/use-sipp-sync.ts` (after P2-1a)
- `lib/wordpress-import-utils.ts` (after P2-1b)
- `hooks/use-collection-media.ts` (after P2-1c)
- `lib/cms-admin/crud.ts` — expand existing test
- `lib/cms-admin/media.ts` (308 lines, most complex admin module)

**Target:** Raise from 31 to ~45 test files.

---

### P3-1 — Add contract tests for drift-prone endpoints

**Problem:** 6 contract tests pin 99 routes. Highest-traffic endpoints
(settings, case-statistics, sipp-schedules) have no contract test.

**Files (new, following existing pattern in `backend/tests/Feature/Api/V1/Contract/`):**
- `SettingContractTest.php` — admin GET/PUT settings response shape
- `CaseStatisticContractTest.php` — admin + public case-statistics shapes
- `SippScheduleContractTest.php` — admin + public sipp-schedule shapes

**Steps:**
1. Seed factory data.
2. Hit each endpoint (admin + public).
3. Assert response keys match the TypeScript interface in `cms-types.ts` /
   `cms-admin-types.ts`.
4. `php artisan test --testsuite=Feature`.

**Risk:** None — additive tests.

---

### P3-2 — Updater: force operator decision (no code)

**Problem:** 13,009 LOC (48% of backend) in `app/Services/Updater/`. ADR-001
written but decision pending. Every developer/agent must context-switch.

**Steps:**
1. Ask operator: does the cPanel hosting plan include SSH/terminal access?
2. If SSH → Option B: prototype `ops/scripts/git-deploy.sh` (50–80 lines),
   test on staging. If successful, gate updater behind `UPDATER_ENABLED=false`
   and archive.
3. If no SSH → Option C: scope the extraction (which classes touch which
   `App\Models`), create `web-cms/updater` Composer package.
4. Record decision in ADR-001.

**No code changes until decision is made and staging-tested.**

---

## Notes / Constraints

- **P0-1 and P0-2 are the only items with active bugs** — do them first, in
  that order.
- **P1-1 and P1-2 are independent quick wins** — do anytime, no ordering.
- **P2-1 must precede P2-2** for each page — can't test a god component.
- **One PR per page decomposition** (P2-1a–e) to keep browser verification tractable.
- **No backend changes during P2-1** — frontend-only refactoring.
- All backend extractions (P1) must pass `php artisan test`, Pint, PHPStan.
- **Menus page (489 lines)** was already partially decomposed (628→489).
  Remaining trim is optional — defer unless touching the page for another reason.
- The prior audit plan also identified H2 (route `cms-admin/media.ts` through
  `adminFormRequest`), H3 (env template vars), H4 (post-deploy smoke check),
  M2 (menus.url nullable), M9/M10/M11 (indexes, CSRF, blob leak). These are
  valid but lower priority than P0–P1. They remain tracked in
  `plan-audit-remediation-2026-08-13.md` and should be picked up after this
  round if not done already.

## Out of Scope

- Rewriting or splitting Updater V2 code (P3-2 is decision + prototype only)
- WordPress importer refactoring (fossilized, sealed, one-time migration)
- Unifying SQLite/MySQL dual-database
- Migrating to generated TypeScript types (blocked on OpenAPI schema coverage
  at 36%; P3-1 contract tests are the interim mitigation)
- Nonce-based CSP for inline scripts (documented accepted-risk)
- Server-level config changes (`expose_php`, LiteSpeed headers)
- Items already completed in round 2 (F1–F5)

## Verification Checklist

- [x] P0-1: `author_id` in `$fillable` — post store test passes
- [x] P0-2: GalleryController routed through MediaFileService — disk assertion passes
- [x] P1-1: HomepageService extracted — visitor stats cache bypass fixed, all homepage tests green
- [x] P1-2: HealthCheckService extracted — StatusController <30 lines, response shape unchanged
- [x] P2-1a: sipp-schedules page decomposed (460→176)
- [x] P2-1b: wordpress-import page decomposed (429→153)
- [x] P2-1c: collections/[id] page decomposed (412→194)
- [x] P2-1d: statistics page decomposed (371→247)
- [x] P2-1e: gallery page decomposed (371→186)
- [x] P2-2: 5 new frontend test files (72 tests) — 36 files / 322 tests total
- [x] P3-1: 3 new contract tests — 36 contract tests pass (557 assertions)
- [x] P3-2: Operator decision recorded in ADR-001 — Option C (no SSH, extract to package)
- [x] Full backend test suite: 880 passed, 1 skipped, 0 failed
- [x] Full frontend test suite: 322 passed, 0 failed
- [x] Typecheck: clean
- [x] Lint: 0 errors (25 pre-existing warnings)
- [x] PHPStan: clean (baseline updated)
- [x] Pint: clean

## Progress

- ✅ P0-1 — Added `author_id` to `Post::$fillable`. Added assertion to `PostCrudTest::test_can_create_post` verifying `author_id` persists. 10/10 tests pass.
- ✅ P0-2 — Injected `MediaFileService` into `GalleryController` via constructor DI. Deleted private `storeMediaFile()` (had `'local'` fallback bug). All 3 call sites now use `$this->mediaFileService->store($file, [], $request->user()->id)`. 26/26 gallery tests pass.
- ✅ P1-1 — Created `HomepageService` with constructor-injected `VisitorStatsService`. Deleted `HomepagePayload`. Removed wasted `storedVisitorStats()` call from inside cache block. Updated all 4 callers (HomepageController, ChromeController, NavigationController, HomepagePayloadShapeTest). ChromeController now uses `VisitorStatsService::snapshot()` (5-min cached) instead of un-cached `storedVisitorStats()`. 18/18 homepage/chrome/navigation tests pass.
- ✅ P1-2 — Created `HealthCheckService` in `app/Services/SystemHealth/`. StatusController shrunk from 227 to 38 lines. Response shape unchanged. 5/5 status tests pass.
