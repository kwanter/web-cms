Plan: Post-Remediation Fixes (2026-08-14 Fresh Audit)

## Progress (2026-08-14 execution)

All 21 items executed. Backend: 916 tests pass. Frontend: 342 tests pass, typecheck + lint clean. CI YAML validated.

- ✅ A1 CI coverage fix — `php artisan test --coverage --min=60` (Laravel runner supports both flags)
- ✅ A2 usePaginatedList stale-closure — batched `setParams` reads fresh URL each call
- ✅ A3 Collections crash — T changed to `AdminCollection[]`, meta from hook
- ✅ A4 Statistics search — redundant `setPage(1)` removed
- ✅ A5 Audit-logs Reset — one batched `setParams` call
- ✅ B1 Duplicate backup — deleted from `console.php`, gated `app.php` registration kept
- ✅ B2 Gallery restore route — added with `withTrashed()`, policy relaxed to both roles
- ✅ B3 Retry method-aware — GET/HEAD/OPTIONS only
- ✅ B4 Timeout overrides — 120s sync/rollback, 300s WordPress import
- ✅ B5 Files filter clobber — `updateUrl` reads fresh URL params
- ✅ C1 PostPolicy → AdminRole
- ✅ C2 MediaFileService orphan — store moved inside transaction
- ✅ C3 Purifier regex — protocol-relative + youtube-nocookie + no-www added
- ✅ C4 VERSION cross-check — tag-vs-VERSION step added before normalization in release.yml
- ✅ C5 Frontend coverage — `@vitest/coverage-v8` installed, threshold 25% (baseline 26%)
- ✅ C6 Pages + Applications migrated to usePaginatedList
- ✅ C7 Gallery Nonaktif filter — `when($request->has(...))` instead of `boolean()`
- ✅ D1 usePaginatedList URL round-trip test (7 tests)
- ✅ D2 Retry method-awareness test (3 tests)
- ✅ D3 Gallery restore test (both roles)
- ✅ D4 RestrictedRoutesTest ghost count removed

Browser-verified: collections (no crash), statistics search (survives + filters), audit-logs Reset (clears all), files type+search coexistence, pages + applications migrated.

## Objective

Fix regressions + new bugs introduced by the 2026-08-13 remediation pass, plus high-priority items the fresh audit discovered. 88 files changed in the remediation; this plan corrects what broke and what was missed.

## Affected Areas

- Backend CI (`.github/workflows/backend.yml`)
- Backend console scheduler (`backend/routes/console.php`, `backend/bootstrap/app.php`)
- Backend routes (`backend/routes/api.php` — missing gallery restore)
- Frontend hooks (`frontend/src/hooks/use-paginated-list.ts`, `use-admin-resource.ts`)
- Frontend pages (`collections`, `statistics`, `audit-logs`, `files`)
- Frontend admin client (`frontend/src/lib/cms-admin/core.ts`)
- Backend policy (`backend/app/Policies/PostPolicy.php`)
- Backend media service (`backend/app/Services/Media/MediaFileService.php`)
- Backend purifier config (`backend/config/purifier.php`)
- Ops scripts (`ops/scripts/cpanel-package.sh`, `ops/cpanel.env.template`)

## Steps

### Phase A — Critical (blocks CI + crashes UI)

1. **A1 Fix PHPUnit coverage invocation** — `backend.yml` uses `--coverage --min=60` which don't exist in PHPUnit 11.5. Replace with `--coverage-text` + external threshold check (e.g. `jq`/php script reading the coverage summary), or use `--coverage-clover` + a separate threshold assertion step. Verify CI YAML loads. Files: `.github/workflows/backend.yml`
2. **A2 Fix `usePaginatedList` stale-closure bug** — root cause of C2+C3+C4. Add batched `setParams(updates: Record<string, string|undefined>)` method that applies all changes to one fresh URL snapshot in a single `router.replace`. Deprecate individual `setPage`/`setSearch`/`setFilter` or make them call `setParams` internally. Files: `frontend/src/hooks/use-paginated-list.ts`
3. **A3 Fix collections page crash** — `collections/page.tsx` types `useAdminResource<AdminPaginatedResponse<AdminCollection>>` but refactored hook unwraps envelope. Change T to `AdminCollection[]` and read `meta` from hook return. Files: `frontend/src/app/cms/dashboard/collections/page.tsx`
4. **A4 Fix statistics page search** — remove redundant `setPage(1)` call in `statistics/page.tsx:94-96` (`setSearch` already resets page). Or fix via A2 batched update. Files: `frontend/src/app/cms/dashboard/statistics/page.tsx`
5. **A5 Fix audit-logs Reset button** — replace 4 sequential `setFilter`/`setSearch` calls with one batched `setParams` call (from A2). Files: `frontend/src/app/cms/dashboard/audit-logs/page.tsx`

### Phase B — High (data safety + broken features)

6. **B1 Remove duplicate backup schedule** — delete `routes/console.php:13` (`Schedule::command('database:backup')->daily()`). Keep the gated `bootstrap/app.php:47` registration. Files: `backend/routes/console.php`
7. **B2 Add gallery restore route** — frontend calls `POST admin/gallery/{id}/restore`, no route exists. Add route in `routes/api.php` gallery block (both roles). `GalleryController::restore()` already exists (unrouted). `GalleryItemPolicy::restore` exists. Add test. Files: `backend/routes/api.php`, `backend/tests/Feature/Api/V1/Admin/GalleryCrudTest.php`
8. **B3 Make retry method-aware** — `core.ts:47` retries any fetch rejection including POST/PUT/DELETE. Change to retry only GET (and HEAD/OPTIONS). Non-idempotent methods get 0 retries. Files: `frontend/src/lib/cms-admin/core.ts`
9. **B4 Add timeout overrides for long ops** — sync/rollback/import callers pass `timeoutMs: 120000` (or higher). Affected: `syncRssFeeds`, `syncSippSchedules`, `syncCaseStatistics`, `rollbackSystemUpdate`, `runWordPressImport`. Files: `frontend/src/lib/cms-admin/{rss,sipp,statistics,system-updates,wordpress-import}.ts`
10. **B5 Fix files page filter clobber** — `file-grid.tsx` `handleTypeChange` and `handleSearch` rebuild URLSearchParams from scratch, dropping the other filter. Both must preserve existing params (or use `updateUrl` with all current values). Files: `frontend/src/components/cms/file-grid.tsx`

### Phase C — Medium (consistency + correctness)

11. **C1 Migrate PostPolicy to AdminRole** — still uses `$user->isAdminIt()` directly. Change to `AdminRole::isAdminIt($user)` for consistency with all other policies. Files: `backend/app/Policies/PostPolicy.php`
12. **C2 Fix MediaFileService orphan-on-failure** — move `$file->store()` inside the `DB::transaction` (or wrap in try/catch that deletes the file on DB failure). Files: `backend/app/Services/Media/MediaFileService.php`
13. **C3 Align purifier iframe regex** — `post-content` profile drops `//youtube.com`, `youtube-nocookie.com`, no-www embeds. Harmonize with the `youtube` profile's broader pattern. Files: `backend/config/purifier.php`
14. **C4 Fix VERSION cross-check ordering** — move the guard in `cpanel-package.sh` to run before `release.yml` normalizes VERSION, or compare the git tag against the committed VERSION file in the release workflow itself. Files: `ops/scripts/cpanel-package.sh`, `.github/workflows/release.yml`
15. **C5 Fix frontend coverage config** — either install `@vitest/coverage-v8` + add `--coverage` to CI test step, or remove the threshold config to avoid dead config. Files: `frontend/vitest.config.ts`, `frontend/package.json`, `.github/workflows/frontend.yml`
16. **C6 Migrate pages + applications pages** — both still use `setTotalPages` side-effect pattern + inline page/search state. Migrate to `usePaginatedList` like other list pages. Files: `frontend/src/app/cms/dashboard/pages/page.tsx`, `applications/page.tsx`
17. **C7 Fix gallery "Nonaktif" filter** — backend `GalleryController.php:33` uses `$request->boolean('is_active')` which treats `is_active=0` as falsy. Change to explicit check: `when($request->has('is_active'), fn($q) => $q->where('is_active', (bool)$request->input('is_active')))`. Files: `backend/app/Http/Controllers/Api/V1/Admin/GalleryController.php`

### Phase D — Test gaps (verify fixes hold)

18. **D1 Add URL round-trip test for `usePaginatedList`** — test that batched `setParams` produces correct URL, that individual updates compose, that page resets on filter change. This test would have caught A2–A5. Files: `frontend/src/hooks/use-paginated-list.test.ts`
19. **D2 Add retry method-awareness test** — verify GET retries on network error, POST does not retry. Files: `frontend/src/lib/cms-admin/core.test.ts`
20. **D3 Add gallery restore test** — verify route returns 200, restores soft-deleted item, both roles can access. Files: `backend/tests/Feature/Api/V1/Admin/GalleryCrudTest.php`
21. **D4 Fix RestrictedRoutesTest ghost `count` field** — `RestrictedRoutesTest.php:66,133` still sends ghost `count` on case-statistic payloads. Remove it. Files: `backend/tests/Feature/RestrictedRoutesTest.php`

## Notes / Constraints

- **A2 is the root-cause fix** for A3+A4+A5. Fix A2 first, then verify A3–A5 are resolved by it before touching individual pages.
- **A1 (CI)** must be fixed before any PR can merge — current CI is red by construction.
- **B1** — verify which schedule registration (`console.php` vs `bootstrap/app.php`) is the canonical one before deleting. The gated one (`app.php`) is correct.
- **B3** — GET-only retry is the safe default. If a specific non-idempotent endpoint needs retry, add an opt-in `retry: true` option per call.
- **C4** — the cleanest fix is adding a tag-vs-VERSION comparison step in `release.yml` before packaging, since `cpanel-package.sh`'s guard is structurally bypassed in CI.
- No new dependencies (except C5: `@vitest/coverage-v8` is a dev-only vitest companion, not a runtime dep).

## Out of Scope

- Updater V1 retirement (6.1) — still needs staging deploy drill
- API signature query-binding (1.1) — still needs prod env rollout
- Phase 5 items from original plan — lower priority
- Monitoring/alerting infrastructure — separate effort
- Recovery bootstrap relocation — tied to 6.1
