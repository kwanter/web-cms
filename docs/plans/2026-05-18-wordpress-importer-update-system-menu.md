# WordPress Importer + Update System CMS Menu Implementation Plan

> For Hermes: implement only after user approval. Use web-cms-codebase + subagent-driven-development if executing in batches.

Goal: add a new admin CMS menu/page for the existing WordPress REST importer, keep/update the existing system updater menu/page, and make both safe for cPanel deployment.

Architecture: Laravel provides admin_it-only API endpoints for WordPress import operations. Next.js CMS dashboard gets a new sidebar entry and importer page. Long-running real imports should use a queued job; analyze/dry-run can run synchronously. Existing updater remains cPanel-compatible.

Tech stack: Laravel 12, Sanctum, Eloquent ImportRun/ImportMapping, existing WordPressRestImporter, Next.js 16 React 19, existing cms-admin-client.

---

## Current State

- Repo: `/Users/macbook/Developer/php/web-cms`
- Existing system update UI:
  - `frontend/src/app/cms/dashboard/system-updates/page.tsx`
  - sidebar item already exists in `frontend/src/app/cms/dashboard/layout.tsx`
  - backend routes: `/api/v1/admin/system-updates/*`
- Existing WordPress REST importer is CLI-only:
  - `backend/app/Console/Commands/AnalyzeWordPressRest.php`
  - `backend/app/Console/Commands/ImportWordPressRestContent.php`
  - `backend/app/Support/Imports/WordPressRestImporter.php`
  - commands:
    - `php artisan wordpress:analyze-rest https://www.pn-tanahgrogot.go.id`
    - `php artisan wordpress:import-rest https://www.pn-tanahgrogot.go.id --dry-run --limit=10`
- Existing models:
  - `backend/app/Models/ImportRun.php`
  - `backend/app/Models/ImportMapping.php`

---

## Acceptance Criteria

1. Sidebar has new `Import WordPress` menu item.
2. `Import WordPress` visible only for `admin_it`.
3. `staff_humas` cannot see menu and receives 403 on API.
4. Importer page supports:
   - source URL input, default `https://www.pn-tanahgrogot.go.id`
   - analyze action
   - dry-run action
   - real import action
   - limit option
   - no-media option
   - force option
   - latest run status
   - run history
5. Real full import avoids PHP request timeout via queued job, or UI clearly limits MVP sync import to small batches.
6. Dry-run does not create posts/media/mappings.
7. System update page still works after sidebar/page changes.
8. Backend tests cover auth + importer API behavior.
9. Frontend lint/build passes for touched files.

---

## Task 1: Add shared WordPress REST analyzer service

Objective: make analyzer reusable by CLI and admin API without shelling out to Artisan.

Files:
- Create: `backend/app/Support/Imports/WordPressRestAnalyzer.php`
- Modify: `backend/app/Console/Commands/AnalyzeWordPressRest.php`
- Test: `backend/tests/Feature/WordPressRestImportApiTest.php`

Implementation notes:
- Service method:
  - `public function analyze(string $baseUrl): array`
- Return structure:
  - `base_url`
  - `posts_count`
  - `media_count`
  - `categories`
  - `sample_posts`
  - `warnings`
- Normalize base URL: trim trailing slash.
- Use same REST root: `/wp-json/wp/v2`.
- Prefer Laravel HTTP client if current command does not already use it, so tests can use `Http::fake()`.

Verification:

```bash
cd /Users/macbook/Developer/php/web-cms/backend
php artisan wordpress:analyze-rest https://www.pn-tanahgrogot.go.id
```

Expected: same or better output than existing command.

---

## Task 2: Add WordPressImportController

Objective: expose admin API for importer page.

Files:
- Create: `backend/app/Http/Controllers/Api/V1/Admin/WordPressImportController.php`
- Modify: `backend/routes/api.php`

Routes under existing admin + Sanctum group:

```php
Route::prefix('wordpress-import')->middleware('admin.role:admin_it')->group(function (): void {
    Route::get('/status', [WordPressImportController::class, 'status']);
    Route::post('/analyze', [WordPressImportController::class, 'analyze']);
    Route::post('/dry-run', [WordPressImportController::class, 'dryRun']);
    Route::post('/import', [WordPressImportController::class, 'import']);
    Route::get('/runs/{importRun}', [WordPressImportController::class, 'show']);
});
```

Controller behavior:
- `status()`:
  - latest `ImportRun` where `source_type = wordpress-rest`
  - last 10 runs
  - default base URL
- `analyze()`:
  - validate `base_url` as URL
  - call `WordPressRestAnalyzer`
- `dryRun()`:
  - validate `base_url`, `limit`, `no_media`
  - call `WordPressRestImporter->import($baseUrl, ['dry_run' => true, ...])`
- `import()`:
  - validate `base_url`, `limit`, `force`, `no_media`
  - recommended: queue job for real imports
  - MVP fallback: require `limit <= 20` for sync import
- `show()`:
  - only allow `source_type = wordpress-rest`
  - return run + mapping count

Security:
- `admin_it` only.
- Validate URLs.
- No arbitrary local file paths.
- No shell commands.

---

## Task 3: Add queued import job for real import

Objective: prevent request timeout during 821 posts + media downloads.

Files:
- Create: `backend/app/Jobs/RunWordPressRestImport.php`
- Modify: `backend/app/Http/Controllers/Api/V1/Admin/WordPressImportController.php`

Job payload:
- `baseUrl`
- `options`
- `startedByUserId` optional

Behavior:
- Create or update `ImportRun` status to queued/running/completed/failed.
- Call `WordPressRestImporter`.
- Store errors in `error_message`.

Important constraint:
- cPanel often uses cron/sync queue. If no worker available, set queue connection strategy clearly:
  - `QUEUE_CONNECTION=database` + cron queue worker, or
  - sync-only small batch import.

Recommendation:
- Phase 1: sync dry-run/analyze, sync real import only when `limit <= 20`.
- Phase 2: queued full import after queue infra confirmed.

Decision point before execution: choose sync-limited MVP vs queued-from-start.

---

## Task 4: Backend API tests

Objective: lock authorization, dry-run safety, and status shape.

Files:
- Create: `backend/tests/Feature/WordPressRestImportApiTest.php`

Tests:
1. `staff_humas` forbidden:
   - `GET /api/v1/admin/wordpress-import/status` → 403
2. `admin_it` status OK:
   - create `ImportRun::factory()` or model row
   - assert latest run returned
3. analyze validates URL:
   - invalid `base_url` → 422
4. dry-run safe:
   - fake WP REST HTTP
   - call dry-run limit 1
   - assert `ImportRun` exists
   - assert no `Post`, `MediaFile`, `ImportMapping` created
5. import limit works:
   - fake WP REST HTTP
   - call import with `limit=1`
   - assert imported count <= 1
6. show rejects non-wordpress run:
   - create `ImportRun` source_type `rss`
   - `GET /runs/{id}` → 404 or 403

Commands:

```bash
cd /Users/macbook/Developer/php/web-cms/backend
php artisan test --filter=WordPressRestImportApiTest
./vendor/bin/pint --test app/Http/Controllers/Api/V1/Admin/WordPressImportController.php app/Support/Imports/WordPressRestAnalyzer.php tests/Feature/WordPressRestImportApiTest.php
```

---

## Task 5: Frontend admin types + client helpers

Objective: give importer page typed API calls.

Files:
- Modify: `frontend/src/lib/cms-admin-types.ts`
- Modify: `frontend/src/lib/cms-admin-client.ts`

Types:

```ts
export type WordPressImportRun = {
  id: number;
  source_type: string;
  source_path: string;
  status: string;
  imported_count: number;
  skipped_count: number;
  failed_count: number;
  started_at: string | null;
  finished_at: string | null;
  error_message: string | null;
  meta_json?: Record<string, unknown> | null;
};

export type WordPressImportStatusResponse = {
  default_base_url: string;
  latest: WordPressImportRun | null;
  data: WordPressImportRun[];
};

export type WordPressAnalyzeResponse = {
  base_url: string;
  posts_count: number;
  media_count: number;
  categories: Array<{ id: number; slug: string; name: string; count?: number }>;
  sample_posts: Array<{ id: number; title: string; slug: string; date?: string }>;
  warnings: string[];
};
```

Client helpers:

```ts
export async function getWordPressImportStatus(): Promise<WordPressImportStatusResponse>
export async function analyzeWordPressImport(payload: WordPressImportRequest): Promise<WordPressAnalyzeResponse>
export async function dryRunWordPressImport(payload: WordPressImportRequest): Promise<{ data: WordPressImportRun }>
export async function runWordPressImport(payload: WordPressImportRequest): Promise<{ data: WordPressImportRun; message?: string }>
export async function getWordPressImportRun(id: number): Promise<{ data: WordPressImportRun }>
```

---

## Task 6: Add WordPress Importer CMS page

Objective: create usable admin page for importer workflow.

Files:
- Create: `frontend/src/app/cms/dashboard/wordpress-import/page.tsx`

Page layout:
- Header:
  - `Import WordPress`
  - subtitle: `Import konten lama dari WordPress REST API`
- Safety alert:
  - backup DB before full import
  - dry-run first
  - media downloads can take time
- Form:
  - base URL input
  - limit number input
  - no-media checkbox
  - force checkbox
- Actions:
  - `Analisis`
  - `Dry Run`
  - `Import Batch`
  - `Refresh`
- Analyze result panel:
  - posts count
  - media count
  - categories
  - sample posts
  - warnings
- Latest run card:
  - status badge
  - imported/skipped/failed
  - started/finished
  - error
- History table:
  - last 10 runs

YAGNI:
- Keep in one file first.
- Extract components only if page becomes too large.

---

## Task 7: Add sidebar menu item

Objective: expose WordPress importer in CMS navigation.

File:
- Modify: `frontend/src/app/cms/dashboard/layout.tsx`

Add after `Menu` or before integrations:

```ts
{
  href: "/cms/dashboard/wordpress-import",
  label: "Import WordPress",
  icon: "M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M7.5 7.5L12 3m0 0l4.5 4.5M12 3v13.5",
  roles: ["admin_it"],
}
```

Keep existing:

```ts
{ href: "/cms/dashboard/system-updates", label: "Update Sistem", ... roles: ["admin_it"] }
```

---

## Task 8: Update system UX polish only if needed

Objective: keep updater clear and cPanel-safe.

File:
- Modify optional: `frontend/src/app/cms/dashboard/system-updates/page.tsx`

Allowed changes:
- clearer cPanel warning text
- show current frontend/backend version more clearly
- show latest checked version after `Cek Update`
- keep install/rollback actions unchanged

Do not change:
- updater driver assumptions
- cPanel restart behavior
- backend installer logic
- symlink/systemd assumptions

---

## Task 9: Verification

Backend:

```bash
cd /Users/macbook/Developer/php/web-cms/backend
php artisan test --filter=WordPressRestImportApiTest
php artisan test --filter=WordPressRestImportTest
php artisan test --filter=SystemUpdateApiTest
./vendor/bin/pint --test
php artisan route:cache
```

Frontend:

```bash
cd /Users/macbook/Developer/php/web-cms/frontend
bunx eslint "src/app/cms/dashboard/wordpress-import/page.tsx" "src/app/cms/dashboard/layout.tsx" "src/lib/cms-admin-client.ts" "src/lib/cms-admin-types.ts"
bun run build
```

Manual QA:
1. Login as `admin_it`.
2. Sidebar shows `Import WordPress` and `Update Sistem`.
3. Open `/cms/dashboard/wordpress-import`.
4. Run `Analisis` with default URL.
5. Run `Dry Run` with `limit=1`.
6. Run `Import Batch` with `limit=1`.
7. Latest run updates.
8. Open `/cms/dashboard/system-updates`; existing UI still loads.
9. Login as `staff_humas`.
10. Sidebar hides `Import WordPress` and `Update Sistem`.
11. Direct API access returns 403.

---

## Rollout Notes

- Full import should happen only after DB backup.
- Recommended sequence on production:

```bash
cd backend
php artisan database:backup
php artisan storage:link
php artisan wordpress:import-rest https://www.pn-tanahgrogot.go.id --dry-run --limit=10
```

Then use CMS UI for batch import.

- If queue-based import is implemented, cPanel needs queue runner/cron configured before full import.
- If queue is not configured, restrict CMS import to small batches and keep CLI for full controlled import.

---

## Open Decision

Choose implementation mode:

A. Sync-limited MVP:
- analyze/dry-run/import from HTTP request
- real import requires `limit <= 20`
- simpler, safer now

B. Queued full import:
- real import dispatches job
- supports full 821-post import from UI
- needs queue/cron confirmation on cPanel

Recommendation: A first, B after queue infra confirmed.
