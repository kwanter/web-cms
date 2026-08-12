# Plan C: Medium-effort improvements — items 7–12

From Round-4 review. Six findings, each independently shippable.

## C1 — Throttle v1/status endpoint (review item 7)

**Problem**: `routes/api.php:176` — unthrottled status endpoint with DB/disk probes, brute-forceable token.

**Affected**: `backend/routes/api.php`

**Steps**:
1. Add `->middleware('throttle:30,1')` to the status route (30 req/min — generous for monitoring, blocks brute force).
2. Verify `StatusController` cache key is token-scoped (not shared across callers).

## C2 — Frontend bun audit as hard gate (review item 8)

**Problem**: `frontend.yml:96` — `bun audit ... || true` swallows all failures.

**Affected**: `.github/workflows/frontend.yml`

**Steps**:
1. Replace `bun audit --production || bun x npm audit --omit=dev || true` with `bun audit --production` (drop the `|| true`).
2. If `bun audit` exits non-zero on the 43 known dev/transitive findings (which are production-safe), scope to `bun audit --production` (already the case — production-only). If it still fails on production deps, investigate and fix.
3. Note: this gate runs only on PR/push CI, not on release (release has its own audit). So a failure blocks merge, not deployment.

## C3 — SettingController cache coherence (review item 9)

**Problem**: query-builder update bypasses model events → `AuditObserver` doesn't fire, `public:cache:version` not bumped.

**Affected**: `backend/app/Http/Controllers/Api/V1/Admin/SettingController.php`

**Steps**:
1. Replace `Setting::query()->where('key', ...)->update(...)` with model-instance write: fetch the model, call `$setting->update(...)`, which fires events.
2. Verify `Cache::forget('homepage:payload')` still runs (or that the observer handles it).
3. Add `Cache::increment('public:cache:version')` or verify the observer does this.
4. Test: update a setting → assert cache version bumped + audit log written.

## C4 — Split homepage payload from chrome layout (review item 10)

**Problem**: `(public)/layout.tsx` calls `getHomepage()` on every route, but only uses `settings` + `visitor_stats`. Full payload serialized into every page.

**Affected**: `frontend/src/app/(public)/layout.tsx`, `frontend/src/lib/cms-client.ts`, possibly a new backend endpoint

**Steps**:
1. Option A (backend): add `GET /api/v1/public/chrome` returning only `{ settings, navigation }` — lightweight, cacheable separately. Update `cms-client.ts` with `getChrome()`.
2. Option B (frontend-only): wrap `getHomepage()` in React `cache()` at the layout level so it dedupes within a request, and split the layout to only fetch the chrome subset. Less clean but no backend change.
3. Measure: the `force-dynamic` routes (`pencarian`, `jadwal-sidang`, preview routes) are the ones that re-fetch per request — verify the improvement targets them.
4. Verify homepage itself still works (it needs the full payload).

**Decision needed**: backend new endpoint (cleaner) vs frontend-only cache (simpler). Recommend backend endpoint — it's the right boundary.

## C5 — Reconcile APP_VERSION across ops templates (review item 11)

**Problem**: `VERSION` = 1.6.0, but ops docs/templates pin 1.3.2–1.4.0.

**Affected**:
- `ops/cpanel.env.template:15` — `APP_VERSION=1.4.0`
- `ops/UPDATE-SYSTEM.md:82`
- `ops/ENVIRONMENT.md:84`
- `ops/DEPLOYMENT.md:287`
- `ops/CPANEL_DEPLOYMENT.md:893`

**Steps**:
1. Remove hardcoded `APP_VERSION` from `cpanel.env.template` (let the updater read from `VERSION` file — `config/updater.php:45` already falls back to the file).
2. Update all ops docs to reference `VERSION` file as the single source, not a hardcoded number.
3. Scan for any other `APP_VERSION=` in docs and remove or make generic.

## C6 — Unify admin pagination wire shapes (review item 12)

**Problem**: 3 different pagination shapes across admin list endpoints.

**Affected**: `SurveyController`, `CaseStatisticController`, `AdminSippScheduleController`, `AdminRssController`, `AuditLogController` (5 controllers using hand-rolled partial meta without `links`)

**Steps**:
1. Audit all 5 controllers' pagination output.
2. Replace hand-rolled `meta` with `BuildsPaginationEnvelope` trait (already used by `PostController`/`PageController`).
3. Verify no frontend consumers depend on the old partial shape — check `cms-admin-types.ts` for paginated response types.
4. Run contract tests.

## Progress

- ✅ **C1** — `v1/status` now throttled (`throttle:30,1`).
- ✅ **C2** — frontend CI audit is a hard gate (`bun audit --production`, no `|| true`).
- ✅ **C3** — `SettingController::update` writes through model instances → `AuditObserver` fires (cache invalidation + audit log).
- ✅ **C4** — new `GET /api/v1/public/chrome` endpoint (settings + navigation + visitor_stats, cached 55s); layout, maklumat-pelayanan, hubungi-kami now use `getChrome()` instead of the full homepage payload; `mapChromeViewModel` param widened; chrome wire-shape contract test added. ⚠️ **Deploy note**: the frontend's next release build hits the live production API, which lacks `/chrome` until the backend is deployed — deploy backend first or the release build fails (fail-closed by design).
- ✅ **C5** — all hardcoded `APP_VERSION` values removed from ops docs/templates; `VERSION` file is the single source of truth (config/updater.php already falls back to it).
- ✅ **C6** — Survey/CaseStatistic/SippSchedule/Rss controllers now use `BuildsPaginationEnvelope` (full links+meta). AuditLogController already emitted the full shape via Laravel resource collection — left unchanged. Frontend consumers use optional chaining — additive-safe.

## Verification

- Backend: `./vendor/bin/pint && ./vendor/bin/phpstan analyse --memory-limit=1G && php artisan test`
- Frontend: `bun run test && bun run typecheck && bun run lint && bun run build` (release build needs prod backend with /chrome; `build:validation` verified locally)
- CI: release.yml / frontend.yml changes validate on next CI run

## Out of scope

- Items 1–6 (Plan A) and item 3 (Plan B).
- Database index additions (noted as "worth fixing" but not in the 7–12 batch).
- God component splits (noted separately).
- globals.css refactor.
