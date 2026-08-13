# Plan: Architecture Improvements — 2026-08-13

## Objective

Address the 6 recommendations from the architecture review. Each item is
scoped to be independently deliverable. Priorities are set by impact-to-effort
ratio, not by finding number.

**Context**: This builds on two prior remediation rounds that already completed
Services/Support consolidation (F1), menus page decomposition (F2), factory
creation (F3), contract test expansion (F4), and frontend test seeding (F5).
This plan targets what remains.

---

## Affected Areas

| ID | Area | Impact | Effort |
|----|------|--------|--------|
| A1 | `docs/adr-001-updater-scope.md` + operator decision | Highest | Low (decision only) |
| A2 | `frontend/src/app/cms/dashboard/{sipp-schedules,wordpress-import,collections,statistics,gallery}/page.tsx` | High | Medium (per-page) |
| A3 | Frontend test files for extracted hooks/helpers | High | Low (per-test) |
| A4 | `backend/app/Support/HomepagePayload.php` → `app/Services/HomepageService.php` | Medium | Low |
| A5 | `backend/app/Http/Controllers/Api/V1/Public/StatusController.php` → `HealthCheckService` | Low | Low |
| A6 | `backend/tests/Feature/Api/V1/Contract/` — new contract tests | Medium | Low |

---

## Steps

### A1 — Updater: force operator decision (no code, unblocks everything)

**Problem**: 13,009 LOC (45% of backend) in `app/Services/Updater/` for a
single-tenant cPanel deploy. ADR-001 written but decision still pending.
Every agent and developer must context-switch around it.

**Steps**:
1. Confirm with operator whether cPanel hosting plan includes SSH/terminal access.
2. If SSH available → Option B (git-pull deploy):
   - Write a 50–80 line `ops/scripts/git-deploy.sh` prototype: `git fetch && git checkout <tag> && php artisan migrate --force && php artisan config:cache && php artisan route:cache && php artisan queue:restart`.
   - Test on staging. Frontend: `bun run build:cpanel` on CI runner, rsync `.next/standalone`.
   - If successful, gate updater behind `UPDATER_ENABLED=false` in production and archive the V2 code.
3. If SSH unavailable → Option C (extract to package):
   - Scope which classes touch `App\Models\{Post,MediaFile,User}` and Filament pages.
   - Create `composer.json` for `web-cms/updater`, move `Updater/` directory, register service provider.
4. If both blocked → Option A (status quo): no code change. Record decision in ADR-001.

**Risk**: A1 step 2 is the only destructive path. Gate behind staging test.
**Verification**: Deploy works end-to-end on staging via the new mechanism.
**Estimated effort**: 2 hours (decision + prototype script); 1 day if extraction.

---

### A2 — Decompose 5 remaining god dashboard pages

**Problem**: 5 pages at 371–460 lines mix data-fetching, form state, DnD state, and render logic. Template already exists from the menus page decomposition (F2 round 2).

**Pattern** (repeat per page):
1. Extract pure helpers (format functions, filters, type maps) to `frontend/src/lib/<domain>-utils.ts`.
2. Extract data-fetching + mutation state to `frontend/src/hooks/use-<domain>.ts`, following `use-admin-resource.ts`.
3. Page component shrinks to render + event wiring (<200 lines).
4. Run `bun run typecheck && bun run lint && bun run test`.
5. Browser-verify: CRUD, filter, sync, pagination on the changed page.

**Order** (by lines + business value):

#### A2a — sipp-schedules (460 lines)
- Extract: `formatDateTime`/`formatDate` → `lib/sipp-utils.ts`, `SyncStatusCard` → `components/cms/sync-status-card.tsx`, sync state → `hooks/use-sipp-sync.ts`.
- **Risk**: Medium — live sync UI with conflict handling.
- **Verify**: Trigger sync, view conflict modal, paginate schedule list.

#### A2b — wordpress-import (429 lines)
- Extract: status polling logic → `hooks/use-wp-import.ts`, format helpers → `lib/wordpress-import-utils.ts`.
- **Risk**: Low — import is admin_it only, well-isolated.
- **Verify**: Dry-run flow, import status polling.

#### A2c — collections/[id] (412 lines)
- Extract: media attachment logic → `hooks/use-collection-media.ts`.
- **Risk**: Medium — drag-drop media ordering.
- **Verify**: Add/remove media, reorder, save.

#### A2d — statistics (371 lines)
- Extract: period filtering + chart data → `hooks/use-statistics.ts`.
- **Risk**: Low — read-heavy, few mutations.
- **Verify**: Filter by period, create/edit statistic.

#### A2e — gallery (371 lines)
- Extract: batch operations + filtering → `hooks/use-gallery-manager.ts`.
- **Risk**: Medium — batch edit, multi-select.
- **Verify**: Batch edit, filter by type, paginate.

**Also consider** (components, not pages):
- `gallery-editor.tsx` (493 lines) — extract sub-components after A2e.
- `accessibility-controls.tsx` (401 lines) — extract settings panel.

**Estimated effort**: 2–3 hours per page. ~12 hours total.

---

### A3 — Test extracted hooks and pure helpers

**Problem**: 11% frontend test ratio (31/275). Must follow A2 — can't test god components.

**Steps** (after each A2 page is decomposed):
1. Write tests for the extracted `use-*` hook (loading, error, mutation, refresh paths).
2. Write tests for the pure `*-utils.ts` helpers (format functions, edge cases).
3. Expand existing `use-admin-resource.test.ts` to cover error/refresh paths.

**Priority test targets** (in order):
- `hooks/use-sipp-sync.ts` (after A2a)
- `lib/wordpress-import-utils.ts` (after A2b)
- `hooks/use-collection-media.ts` (after A2c)
- `lib/cms-admin/crud.ts` — expand existing test
- `lib/cms-admin/media.ts` (308 lines, most complex admin module)

**Target**: Raise from 31 to ~45 test files. Prioritize pure logic over DOM rendering.
**Estimated effort**: 1 hour per test file. ~10 hours total.

---

### A4 — Extract HomepagePayload to HomepageService

**Problem**: `app/Support/HomepagePayload.php` is a 160-line static god class
querying 12 models, managing cache, and assembling the full homepage payload.

**Steps**:
1. Create `backend/app/Services/HomepageService.php`.
2. Move all logic from `HomepagePayload`. Convert static methods to instance
   methods. Inject `VisitorStatsService` via constructor (already resolved
   via `app()` in current code).
3. Keep `HomepagePayload` as a 1-line facade delegating to `app(HomepageService::class)`
   for backward compat, or update the single caller (`HomepageController`).
4. Consolidate `storedVisitorStats()` (5 separate queries) into a single query
   or cache lookup — currently hits the DB 5 times per homepage render
   (partially mitigated by 55-min cache, but the visitor stats override
   bypasses cache every request).
5. Move the cache key `'homepage:payload'` to a constant.
6. Run `php artisan test --filter=Homepage`.
7. Run `./vendor/bin/pint && ./vendor/bin/phpstan analyse`.

**Affected files**:
- `backend/app/Support/HomepagePayload.php` (delete or facade)
- `backend/app/Services/HomepageService.php` (new)
- `backend/app/Http/Controllers/Api/V1/Public/HomepageController.php` (update import)
- `backend/app/Http/Controllers/Api/V1/Public/NavigationController.php` (if it references HomepagePayload::navigation)

**Risk**: Low — logic moves verbatim, no behavior change. Test suite covers homepage endpoint.
**Verification**: Homepage contract test passes, manual homepage load confirms data renders.
**Estimated effort**: 2 hours.

---

### A5 — Extract StatusController health checks to HealthCheckService

**Problem**: `StatusController.php` (227 lines) runs 5 inline infrastructure
checks (DB, cache, queue, disk, deploy info). Breaks the thin-controller pattern.

**Steps**:
1. Create `backend/app/Services/SystemHealth/HealthCheckService.php`.
2. Move `checkDatabase()`, `checkCache()`, `checkQueue()`, `checkDisk()`,
   `appInfo()`, `deployInfo()` to the service as public methods.
3. Keep the 60s cache TTL per check (move `CACHE_TTL_SECONDS` constant to service).
4. `StatusController::__invoke` becomes ~15 lines: auth gate → service → response.
5. Write a unit test for `HealthCheckService` that mocks DB/Cache/Queue.
6. Run `php artisan test --filter=Status`.

**Affected files**:
- `backend/app/Http/Controllers/Api/V1/Public/StatusController.php` (shrink)
- `backend/app/Services/SystemHealth/HealthCheckService.php` (new)
- `backend/tests/Unit/Services/SystemHealth/HealthCheckServiceTest.php` (new)

**Risk**: None — pure extraction, no behavior change.
**Verification**: Status endpoint returns identical response shape.
**Estimated effort**: 1.5 hours.

---

### A6 — Add contract tests for drift-prone endpoints

**Problem**: 6 contract tests pin 99 routes. Highest-traffic endpoints
(settings, case-statistics, sipp-schedules) have no contract test.

**Steps**:
1. Create contract tests following the existing pattern in
   `backend/tests/Feature/Api/V1/Contract/`:
   - `SettingContractTest.php` — admin GET/PUT settings response shape
   - `CaseStatisticContractTest.php` — admin + public case-statistics shapes
   - `SippScheduleContractTest.php` — admin + public sipp-schedule shapes
2. Each test: seed factory data, hit endpoint, assert response keys match
   the TypeScript interface in `cms-types.ts` / `cms-admin-types.ts`.
3. Run `php artisan test --testsuite=Feature`.

**Risk**: None — additive tests.
**Verification**: New tests pass, existing tests unaffected.
**Estimated effort**: 1 hour per test. ~3 hours total.

---

## Notes / Constraints

- **A1 is a prerequisite for nothing code-level**, but it's the highest-impact
  simplification. The decision can proceed in parallel with A2–A6.
- **A2 must precede A3** for each page — can't test a god component, only its
  extracted parts.
- **A4 and A5 are independent quick wins** — do them anytime, no ordering.
- **A6 is independent** — additive tests, no code changes.
- **One PR per page decomposition** (A2a–A2e) to keep browser verification tractable.
- **No backend changes during A2** — frontend-only refactoring.
- All backend extractions (A4, A5) must pass `php artisan test`, Pint, and PHPStan.

## Out of Scope

- Rewriting or splitting Updater V2 code (A1 is decision + prototype only)
- WordPress importer refactoring (fossilized, sealed)
- Unifying SQLite/MySQL dual-database
- Migrating to generated TypeScript types (blocked on OpenAPI schema coverage;
  A6 contract tests are the interim mitigation)
- Nonce-based CSP for inline scripts (documented accepted-risk in `next.config.ts`)
- Decomposing `gallery-editor.tsx` (493 lines) — deferred until after A2e
- Server-level config changes (`expose_php`, LiteSpeed headers)

## Verification Checklist

- [ ] A1: Operator decision recorded in ADR-001
- [ ] A1 (if Option B): `git-deploy.sh` tested on staging
- [ ] A2a: sipp-schedules page decomposed + browser-verified
- [ ] A2b: wordpress-import page decomposed + browser-verified
- [ ] A2c: collections/[id] page decomposed + browser-verified
- [ ] A2d: statistics page decomposed + browser-verified
- [ ] A2e: gallery page decomposed + browser-verified
- [ ] A3: ~14 new frontend test files added (target 45 total)
- [ ] A4: HomepageService extracted, HomepagePayload deleted/facaded
- [ ] A5: HealthCheckService extracted, StatusController <30 lines
- [ ] A6: 3 new contract tests (settings, case-statistics, sipp-schedules)
