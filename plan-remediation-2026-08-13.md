# Remediation Plan — 2026-08-13 Architecture Audit

## Progress (2026-08-13 execution)

- ✅ Phase 0 (0.1–0.4)
- ✅ Phase 1 — 1.2, 1.3, 1.4 done; **1.1 NOT executed** (env-only prod rollout, needs coordinated frontend+backend deploy)
- ✅ Phase 2 (2.1–2.5)
- ✅ Phase 3 (3.1–3.5)
- ✅ Phase 4 (4.1–4.4)
- ⏸ Phase 5 — not executed (lower priority, as time permits)
- ✅ Phase 6 — 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8 done; **6.1 NOT executed** (Updater dual-gen retirement blocked on full deploy-pipeline staging drill)
- ✅ Browser verification: berita pagination (2/3 nav), files filter+reload persistence, posts pagination, audit-logs, rss-feeds, gallery; mobile no overflow on public pages. 401 auto-redirect covered by vitest only (session-expiry flow not manually exercised).

## Objective

Resolve all findings from the four-axis architecture audit (backend, frontend, security, testing/CI) in priority order. Each phase is independently shippable.

---

## Phase 0 — Quick Wins (broken features, estimated 1–2 hours)

### 0.1 Fix files page pagination/filtering
- **Problem**: `files/page.tsx:28` always fetches page 1, ignores URL params that `FileGrid` writes.
- **Fix**: Read `page`, `type`, `search` from `useSearchParams()`, pass to `listMediaFiles()`, add to effect deps.
- **Files**: `frontend/src/app/cms/dashboard/files/page.tsx`
- **Verify**: Navigate page 2, filter by type, search, reload — state persists.

### 0.2 Fix `bulkDownloadMediaFiles` missing CSRF
- **Problem**: `media.ts:181` POSTs without `X-XSRF-TOKEN` → 419 in prod.
- **Fix**: Route through `adminFormRequest` or add `ensureCsrfToken()` call. Unify all 3 multipart methods (`uploadMediaFile`, `bulkDownloadMediaFiles`, `replaceMediaFile`) to use `adminFormRequest`.
- **Files**: `frontend/src/lib/cms-admin/media.ts`
- **Verify**: `bun run test` on media module, manual bulk-download from gallery.

### 0.3 Fix `CaseStatistic` ghost `count` field
- **Problem**: `CaseStatisticController.php:112` validates `count` but column was dropped — silent data loss.
- **Fix**: Remove `count` from validation rules; verify `CaseStatistic::$fillable` matches actual columns. Check `UpdateCaseStatisticRequest` if one exists.
- **Files**: `backend/app/Http/Controllers/Api/V1/Admin/CaseStatisticController.php`, any Form Request for case statistics.
- **Verify**: `php artisan test --filter=CaseStatistic`

### 0.4 Fix upload disk mismatch (dead `'public'` fallback)
- **Problem**: `MediaFileService.php:66` uses `config('filesystems.default', 'public')` but default is `'local'`. Attachments 404.
- **Fix**: Hardcode `'public'` disk in `MediaFileService::store()` and `UploadController::uploadAttachment()` — remove the dead fallback. Both must match `PUBLIC_DISK_ROOT` convention.
- **Files**: `backend/app/Services/Media/MediaFileService.php:66-68`, `backend/app/Http/Controllers/Api/V1/Admin/UploadController.php:34,73`
- **Verify**: Upload attachment with `FILESYSTEM_DISK=local` set → file accessible at `/storage/attachments/...`

---

## Phase 1 — Security Hardening (estimated 3–4 hours)

### 1.1 Migrate runtime API signature to query-bound scheme
- **Problem**: Runtime key signs `timestamp.METHOD.path.bodyHash` — query string not bound. Cache poisoning + replay risk.
- **Fix**: Switch deployed runtime to `build-v1` credential (`X-API-Key-Id: build-v1`). The query-bound signing path already exists in `ValidateApiSignature.php:131-141` and `cms-transport.ts:294-312`. Requires:
  1. Set `BACKEND_API_KEY_ID=build-v1` in frontend runtime env
  2. Ensure `BACKEND_API_BUILD_SHARED_SECRET` is set on backend (64 hex chars)
  3. Verify `cms-transport.ts:217-218` resolves to build-v1 path
  4. Narrow replay window if desired (currently ±300s runtime vs −120/+30s build-v1)
- **Files**: No code changes if both sides already support build-v1 — env + deployment change. Verify contract tests pass.
- **Verify**: `php artisan test --filter=ApiSignature`, manual signed read with build-v1 key.
- **Risk**: Coordinate frontend+backend env rollout — both must switch simultaneously.

### 1.2 Tighten purifier iframe allowlist
- **Problem**: `purifier.php:41` regex `[^/]+/storage/` matches `evil.com/storage/...`.
- **Fix**: Replace with explicit hostname pattern: `%^https?://(www\.youtube\.com/embed/|player\.vimeo\.com/video/|localhost:[0-9]+/storage/)` — remove the catch-all `[^/]+/storage/` alternation. If self-hosted video storage iframe is needed, use the app's configured `APP_URL`.
- **Files**: `backend/config/purifier.php:41`
- **Verify**: Create post with `<iframe src="https://evil.com/storage/x">` → stripped. YouTube/Vimeo preserved.

### 1.3 Fix iframe sandbox ineffectiveness
- **Problem**: `sanitize-html.ts:69` uses `allow-scripts allow-same-origin` = no sandbox.
- **Fix**: Remove `allow-same-origin` from the sandbox attribute. YouTube/Vimeo embeds work with `allow-scripts` alone.
- **Files**: `frontend/src/lib/sanitize-html.ts:66-74`
- **Verify**: Embed YouTube video in post → renders. Check no script execution from frame.

### 1.4 Throttle `/v1/health`
- **Problem**: Unthrottled DB-touching endpoint.
- **Fix**: Add `->middleware('throttle:60,1')` to the health route, or make it DB-free (return static JSON without `Setting::value`).
- **Files**: `backend/routes/api.php:176`
- **Verify**: `for i in $(seq 1 70); do curl -s localhost:8000/api/v1/health; done` → 429 after 60.

---

## Phase 2 — Frontend Reliability (estimated 3–4 hours)

### 2.1 Global 401/session-expiry handling
- **Problem**: Mid-session expiry leaves stale auth state, user stuck.
- **Fix**: Add a response interceptor in `core.ts` (or wrap `adminRequest`) that on 401:
  1. Calls `auth-context.tsx` logout to clear user state
  2. Redirects to `/cms/login?redirect=...`
  Expose a callback hook from `AuthProvider` that `adminRequest` can invoke.
- **Files**: `frontend/src/lib/cms-admin/core.ts`, `frontend/src/contexts/auth-context.tsx`
- **Verify**: Log in, shorten session timeout, wait → auto-redirect to login.

### 2.2 Route direct `fetch()` calls through admin client
- **Problem**: 3 raw `fetch` calls bypass error handling + CSRF contract.
- **Fix**:
  - `audit-logs/page.tsx:59` → use `adminList` from `cms-admin/` audit-logs module
  - `rss-feeds/page.tsx:116` → add `rss.ts` admin function if missing, use it
  - `use-sipp-schedules.ts:67` → use existing `sipp.ts` admin function
- **Files**: `frontend/src/app/cms/dashboard/audit-logs/page.tsx`, `rss-feeds/page.tsx`, `frontend/src/hooks/use-sipp-schedules.ts`
- **Verify**: `bun run typecheck`, manual load of each page.

### 2.3 Add admin API client retry/timeout
- **Problem**: Zero retry/timeout on admin requests. 50MB uploads die on transient blips.
- **Fix**: Add `AbortController` timeout (30s default, 120s for uploads) + 1 retry on network errors (not on 4xx). Reuse the pattern from `cms-transport.ts:774-849` but simpler (admin calls are not signed).
- **Files**: `frontend/src/lib/cms-admin/core.ts`
- **Verify**: `bun run test` on admin client tests, manual upload test.

### 2.4 Extract reusable Pagination component
- **Problem**: Same pagination UI duplicated ≥8×.
- **Fix**: Create `frontend/src/components/cms/pagination.tsx`. Props: `currentPage`, `totalPages`, `onPageChange`. Replace all 8 inline copies.
- **Files**: New component + edits to `posts/page.tsx`, `users/page.tsx`, `surveys/page.tsx`, `statistics/page.tsx`, `gallery/page.tsx`, `rss-feeds/page.tsx`, `sipp-schedules/page.tsx`, `file-grid.tsx`.
- **Verify**: `bun run typecheck`, visual check on each page.

### 2.5 Fix `useAdminResource` side-effect anti-pattern
- **Problem**: Fetcher mutates external state (`setTotalPages`, `setStats`) — couples data layer to UI.
- **Fix**: Change `useAdminResource` to return `{ data, meta, error, loading, refetch }`. Move pagination meta out of side-effects into return value.
- **Files**: `frontend/src/hooks/use-admin-resource.ts`, all consuming pages.
- **Verify**: `bun run typecheck`, `bun run test --filter=use-admin-resource`.

---

## Phase 3 — Backend Architecture Cleanup (estimated 2–3 hours)

### 3.1 Track attachment uploads in `MediaFile`
- **Problem**: `uploadAttachment()` writes files with no DB record — orphans, invisible to cleanup/usage.
- **Fix**: Create `MediaFile` record in `uploadAttachment()` using `MediaFileService::store()` (or a variant that accepts a target directory). Remove the hand-rolled `MediaFile::create` in `uploadImage()` too — both should funnel through `MediaFileService`.
- **Files**: `backend/app/Http/Controllers/Api/V1/Admin/UploadController.php`
- **Verify**: Upload attachment → appears in media library. `media:purge-expired-trash` cleans it.

### 3.2 Deduplicate `GalleryController::deleteMediaFile()`
- **Problem**: Private method duplicates `MediaFileService::destroy()`, missing `exists()` guard.
- **Fix**: Replace calls to `$this->deleteMediaFile($mf)` with `$this->mediaFileService->destroy($mf)`. Remove the private method.
- **Files**: `backend/app/Http/Controllers/Api/V1/Admin/GalleryController.php:266-274`
- **Verify**: `php artisan test --filter=Gallery`

### 3.3 Cache `/public/navigation`
- **Problem**: 4 DB queries per request, no `CachesPublicResponses`.
- **Fix**: Add `CachesPublicResponses` trait to `NavigationController`, or wrap in `Cache::remember('public:navigation', 300, ...)`.
- **Files**: `backend/app/Http/Controllers/Api/V1/Public/NavigationController.php`
- **Verify**: Two requests → second served from cache (check query log).

### 3.4 Fix `SettingController` unvalidated value passthrough
- **Problem**: Unknown setting keys pass values through untyped.
- **Fix**: In `SettingController::update()`, reject unknown keys (only persist keys that exist in `$existing` collection AND have a normalize rule). Or: validate value type per key.
- **Files**: `backend/app/Http/Controllers/Api/V1/Admin/SettingController.php:64-88`
- **Verify**: `php artisan test --filter=Setting`

### 3.5 Add `storeBatch` mimetypes validation
- **Problem**: Batch upload lacks magic-byte cross-check, has `mov` without MIME allowlist.
- **Fix**: Add `mimetypes:image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm,video/quicktime` to `files.*` rule.
- **Files**: `backend/app/Http/Controllers/Api/V1/Admin/GalleryController.php:229`
- **Verify**: Upload renamed malicious file → rejected.

---

## Phase 4 — CI / Testing (estimated 4–6 hours, ongoing)

### 4.1 Add coverage thresholds to CI
- **Backend**: Add `--coverage --min=80` to PHPUnit in `backend.yml` (Xdebug needed). Start with `--min=60` if 80 is unrealistic.
- **Frontend**: Add `coverage: { provider: 'v8', reporter: ['text', 'lcov'], thresholds: { lines: 60, functions: 60 } }` to `vitest.config.ts`. Remove `**/app/**/page.tsx` from `coverage.exclude`.
- **Files**: `.github/workflows/backend.yml`, `.github/workflows/frontend.yml`, `frontend/vitest.config.ts`
- **Verify**: CI run with coverage report.

### 4.2 Release pipeline parity
- **Problem**: `release.yml` skips PHPStan, MySQL, spec-drift.
- **Fix**: Add `phpstan analyse` step, add MySQL matrix job, add Scramble spec-drift check to `release.yml`. Or: make `release.yml` depend on the same reusable workflow that `backend.yml` uses.
- **Files**: `.github/workflows/release.yml`
- **Verify**: Release dry-run includes all PR checks.

### 4.3 CMS admin page tests (highest-value coverage)
- **Priority targets** (by risk): `posts`, `files`, `gallery`, `system-updates`, `wordpress-import`, `users`, `settings`.
- Write component-render tests that verify:
  - Data loads from the correct API client function
  - CRUD actions call the right endpoint
  - Error states render correctly
  - Pagination works
- **Files**: New `*.test.tsx` files alongside each page.
- **Verify**: `bun run test` with coverage on `src/app/cms/**`.

### 4.4 Backend admin endpoint tests
- **Priority targets**: `SurveyController` (admin CRUD), `AuditLogController`, `PageController` (admin CRUD).
- Write Feature tests covering: index, store, show, update, destroy, authorization (both roles).
- **Files**: New test files in `backend/tests/Feature/Api/V1/Admin/`.
- **Verify**: `php artisan test --filter=Survey` etc.

---

## Phase 5 — Lower Priority (as time permits)

| ID | Task | Effort |
|----|------|--------|
| 5.1 | Add FK constraint to `sessions.user_id` (migration) | 15 min |
| 5.2 | Add index to polymorphic `record_id`/`entity_id` columns | 15 min |
| 5.3 | Decompose `menus/page.tsx` (490 lines) | 1 hour |
| 5.4 | Decompose `gallery-editor.tsx` (495 lines) | 1 hour |
| 5.5 | Extract `useAdminPagination<T>` hook from duplicated list-page logic | 1 hour |
| 5.6 | Cache `CaseStatisticController` public reads (add `CachesPublicResponses`) | 15 min |
| 5.7 | Fix `HomepageService` visitor_stats staleness mismatch (move inside cache closure or document as intentional) | 30 min |
| 5.8 | Eager-load menu recursion (`with('children.children')`) to fix N+1 | 15 min |
| 5.9 | Remove dead `getLatestMaklumatPosts` in `cms-client.ts:250` | 5 min |
| 5.10 | Add aggregate size cap to batch upload (`max:51200` × 20 = ~1GB) | 15 min |
| 5.11 | Run `check:isr-manifest` in frontend CI | 10 min |

---

## Phase 6 — Architecture-Level Problems (structural, above itemized fixes)

### 6.1 Updater subsystem: dual generation + duplicated critical path (HIGHEST)
- **Problem**: ~13k LOC ≈ 45% of backend. V1 default-on (`config/updater.php:7`), V2 default-off (`:76`), interlocked via DB-row + cache-lock handshake (`LegacyInterop.php:26-75`). Critical install path implemented twice: Laravel `BootstrapService` + plain-PHP `bootstrap-runner/bootstrap-v1.php` (~1.3k LOC, `@noinspection ALL`). Recovery runner lives in `backend/public/` — overwritten by the swap it must recover from.
- **Fix**: Follow `docs/adr-001-updater-scope.md` Option C (extract/retire V1). Near-term: disable `legacy_enabled`, enable `v2_enabled`, keep one generation live. Move recovery bootstrap outside the swapped tree (e.g. `backend/recovery/`, excluded from package inventory).
- **Files**: `backend/config/updater.php`, `backend/app/Services/Updater/LegacyInterop.php`, `ops/scripts/cpanel-package.sh` (inventory)
- **Verify**: Full deploy-pipeline test per `backend/app/Services/Updater/README.md` dependency map.

### 6.2 Authorization: collapse 3 sources to 1 (HIGH)
- **Problem**: Route middleware, Gate policies, `AdminAccess` contradict each other (`CaseStatisticPolicy`, `ApplicationPolicy` say both roles; routes say `admin_it`; `CollectionPolicy` returns `true` for any user). Enforcement in only ~half the controllers.
- **Fix**: Single authority = route middleware tiers in `routes/api.php`. Delete or mirror policies via one shared helper. Remove `app/Support/AdminAccess.php` (only 2 Filament callers: `CutoverControl.php:52`, `SiteSettings.php:40` — switch to `can()` on route-declared abilities).
- **Files**: `backend/routes/api.php`, `backend/app/Policies/*`, `backend/app/Support/AdminAccess.php`
- **Verify**: `php artisan test --filter=Authorization` + grep no bare `canViewAudit` callers.

### 6.3 Cache invalidation: centralize version bump (HIGH)
- **Problem**: `public:cache:version` protocol enforced by writer discipline. Broken in 3 places: `RssSyncService` + `YoutubeSyncService` never bump (SippSync does, `SippSyncService.php:318-319`), `chrome:payload` never invalidated, 9 models unobserved (`AppServiceProvider.php:50-57`). 4 TTL regimes.
- **Fix**: One `PublicCacheInvalidator` service; every write path (observers, sync services, manual writes) calls it. Add MediaFile, Collection, SippSchedule, RssItem, YoutubeItem, Category, Tag, PostMedia observers.
- **Files**: `backend/app/Providers/AppServiceProvider.php`, `backend/app/Services/Integrations/{Rss,Youtube}SyncService.php`, new service
- **Verify**: Manual RSS sync → homepage shows new items within TTL; test asserting bump on each write path.

### 6.4 Frontend admin: one paginated-list contract + one fetch chokepoint (HIGH)
- **Problem**: 40 client-side dashboard pages. Raw-`fetch` bypasses `adminRequest` in 4+ sinks; 2 don't check `response.ok` (`use-sipp-schedules.ts:67`, `rss-feeds/page.tsx:116`) — 401/419/500 resolve as empty lists. Triplicated list-state, no cancellation (`use-admin-resource.ts:22-29` races). 3 editor pipelines (legacy, wp-editor, gallery).
- **Fix**: Extract `usePaginatedList<T>` hook (URL-synced page/search/filter, AbortController, returns `{data, meta, error, refetch}`). Route every fetch through `adminRequest`/`adminFormRequest` — delete `getBrowserApiBase()` imports from pages/hooks. Deprecate legacy editors in favor of wp-editor pattern.
- **Files**: new `frontend/src/hooks/use-paginated-list.ts`, `frontend/src/lib/cms-admin/core.ts`, all dashboard list pages
- **Verify**: `bun run typecheck` + `bun run test`; manual: kill session mid-list → redirect, not empty list.

### 6.5 Public listing pages: wire pagination end-to-end (HIGH — user-visible)
- **Problem**: All public list routes (`berita`, `artikel`, `pengumuman`, `kegiatan`, `liputan`, `prestasi`, `relaas`, `ucapan`, `lelang`, `galeri`) call `getPosts()`/`getGallery()` without page param; footer hardcodes "Halaman 1 dari 1" (`listing.tsx:66,116,135`). Content past page 1 unreachable site-wide.
- **Fix**: Read `searchParams.page`, pass to `getPosts(..., page)`, render real footer from `current_page`/`last_page`. One shared listing component — the 10 slug pages are near-identical ISR copies (`generateStaticParams` returning `[]` + `notFound()` + fetcher).
- **Files**: `frontend/src/app/(public)/*/page.tsx`, `frontend/src/components/public/listing.tsx`
- **Verify**: Browse page 2 on berita, verify ISR + URL state persist.

### 6.6 Wire contract: pin all three shapes (MEDIUM)
- **Problem**: Backend emits 3 pagination shapes (trait envelope / raw paginator / hand-rolled no-meta). `CaseStatisticController:48` emits raw model attributes, no Resource. Frontend `cms-admin-types.ts` hand-maintained, no runtime validation, drift already present (RSS untyped, `data ?? result` ambiguity in `media.ts:84`, `uploads.ts:49-51`, `wp-editor-api.ts:87,92`).
- **Fix**: All admin list endpoints use `BuildsPaginationEnvelope` + Resource. Extend contract tests to every list endpoint. Frontend: zod schemas (already in deps?) or type-only + one shared `unwrapData` helper; kill `result.data ?? result` unions.
- **Files**: `backend/app/Http/Controllers/Api/V1/Admin/*`, `backend/tests/Feature/Api/V1/Contract/*`, `frontend/src/lib/cms-admin-types.ts`
- **Verify**: `php artisan test --testsuite=Contract` + `bun run typecheck`.

### 6.7 Ops: release gate parity, backups, observability (MEDIUM)
- **Problem**: `release.yml` skips PHPStan/MySQL/spec-drift (PR gate has them). Backups single-copy, same filesystem as DB, no schedule (no `->schedule(` in `backend/app`), silent failure. No monitoring/alerting/log shipping. `UPDATE-SYSTEM.md` omits required `queue:work` cron. `cpanel-package.sh:280` packages committed `VERSION` unchecked vs CLI arg.
- **Fix**: Reuse `backend.yml` jobs in `release.yml`. Add scheduled backup command (daily) + off-host copy step. Document queue:work cron + nonce-phrase handling in `UPDATE-SYSTEM.md` as mandatory. Cross-check `VERSION` file vs tag in package script — fail if mismatch.
- **Files**: `.github/workflows/release.yml`, `backend/app/Console/Commands/BackupDatabase.php`, `backend/routes/console.php`, `ops/UPDATE-SYSTEM.md`, `ops/scripts/cpanel-package.sh`
- **Verify**: Release dry-run shows all PR checks; `cpanel-package.sh 9.9.9` with `VERSION=1.0.0` fails.

### 6.8 Test coverage: remove structural exclusions (LOW-MEDIUM)
- **Problem**: `vitest.config.ts:19-23` excludes `**/app/**/page.tsx` — all ~65 pages absent from coverage. Only 2 of 13 `cms-admin/` modules tested. Backend: app layer (~16k LOC) far thinner than Updater's 40+ fault-matrix suites. No coverage thresholds anywhere.
- **Fix**: Remove page.tsx exclusion. Add thresholds (backend `--min=60` start, frontend `lines: 60`). Write page-render tests for highest-risk pages (`posts`, `files`, `gallery`, `system-updates`, `wordpress-import`) asserting correct client call + error state.
- **Files**: `frontend/vitest.config.ts`, `.github/workflows/{backend,frontend}.yml`
- **Verify**: CI run with coverage report visible.

## Constraints

- Each phase ships independently. Phase 0 can be a single PR.
- Backend changes require `php artisan test` + `./vendor/bin/phpstan analyse` before merge.
- Frontend changes require `bun run typecheck` + `bun run test` + `bun run lint` before merge.
- Phase 1.1 (API signature migration) requires coordinated frontend+backend env rollout — not a code-only change.
- No new dependencies. All fixes use existing packages/tools.

## Out of Scope

- Updater subsystem refactoring (sealed, ~13k LOC, already well-tested)
- WordPress importer changes (fossilized migration, wired but not active)
- Filament admin panel customization
- Infrastructure/cPanel deployment pipeline changes
- New features or UI redesigns
