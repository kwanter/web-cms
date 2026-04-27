---
report_id: sre-reliability-backend-20260427
generated: 2026-04-27
mode: reliability-review
scope: backend/
stack: Laravel 12 + Filament v4 + MySQL (prod) / SQLite (local) + Sanctum SPA auth
tests: 66 passing, 286 assertions
---

# Reliability Assessment: backend/

## Executive Summary

**Overall Risk Level: MEDIUM-HIGH**

The codebase has solid fundamentals (Laravel 12 framework, good test coverage, Sanctum auth, audit logging), but has significant gaps in production reliability. The most critical concerns are: (1) no database transactions on multi-step operations, (2) no graceful degradation when external integrations fail, (3) bare exception handling configuration, (4) aggressive cache invalidation causing thundering herd risk, and (5) unvalidated production configuration.

**SLO Target (recommended):**
- Availability: 99.5% (43.8 min downtime/month)
- API Latency P99: < 1000ms
- Error Rate: < 0.5%

---

## 1. Exception Handling

### Configuration

`bootstrap/app.php` line 34-36:
```php
->withExceptions(function (Exceptions $exceptions): void {
    //
})
```

The exception handler is completely empty. No custom rendering, no ignored exceptions, no reported exceptions.

**Findings:**

| Risk | Description |
|------|-------------|
| HIGH | No custom exception rendering. All exceptions bubble to generic Laravel error pages. In production (APP_DEBUG=false), this leaks no stack traces, but also provides no structured error responses for API clients. |
| MEDIUM | No `ignore` registration for expected exceptions (e.g. `NotFoundHttpException`, `AuthenticationException`, `AuthorizationException`). These are handled by Laravel defaults, which is acceptable, but not explicit. |
| MEDIUM | No global exception reporting configuration. `Log::error()` is not explicitly configured for API exceptions. Relies on Laravel's default `report` method. |
| LOW | `ScanException` (app/Exceptions/ScanException.php) has structured factory methods with error codes (1001-1006), but is only used in the `project:scan` command -- not in production code paths. |

**SLO Impact:** Low direct impact. API returns generic 500 for unhandled exceptions, which is acceptable but not optimal for client experience.

**Recommendations:**
1. Register a custom API exception handler that returns consistent JSON error shapes (`{"error": {"code": "...", "message": "..."}}`).
2. Add `dontReport` for `ValidationException` and `NotFoundHttpException` (they are already not reported by default, but make it explicit).
3. Configure `shouldRender` for non-HTML clients to always return JSON on 4xx/5xx.

---

## 2. Database Transactions

### Current State

Controllers use bare Eloquent operations with no explicit transaction wrapping:

```php
// PostController::update -- orphan cleanup runs outside transaction
$post->update($request->validated());
if ($post->isDirty('content') && $oldContent !== null) {
    $cleanup = app(PostMediaCleanupService::class);
    $orphans = $cleanup->findOrphansByFilePaths($post, $filePaths);
    foreach ($orphans as $media) {
        $cleanup->deleteMediaAndFile($media);  // could fail mid-loop
    }
}
```

```php
// SyncPostGalleryAction::execute -- no transaction
foreach ($post->media()->where(...)->get() as $item) {
    $galleryItem = GalleryItem::query()->updateOrCreate(...);
}
GalleryItem::query()->where('source_post_id', $post->id)->whereNotIn('id', $syncedIds)->delete();
```

```php
// WordPressImporter::import -- try-catch exists but no DB transaction
$run = ImportRun::query()->create([...]);
try {
    foreach ($items as $item) {
        Post::query()->updateOrCreate(...);
        ImportMapping::query()->updateOrCreate(...);
    }
} catch (Throwable $exception) {
    $run->update(['status' => 'failed', ...]);
    throw $exception;
}
```

**Findings:**

| Risk | Description |
|------|-------------|
| HIGH | `WordPressImporter` runs hundreds of DB operations without a transaction. A failure midway leaves the DB in a partial state (some posts imported, some not, mappings inconsistent). The import is idempotent (checksum-based) so re-running fixes it, but this is not guaranteed behavior. |
| HIGH | `PostController::update` performs orphan media cleanup in a loop after `update()`. If `deleteMediaAndFile` fails on the 3rd of 10 orphans, the post update is committed but some orphans remain. |
| MEDIUM | `SyncPostGalleryAction` could leave `GalleryItem` records orphaned if an `updateOrCreate` fails after a partial delete. |
| LOW | `uploadMediaBatch` creates multiple `PostMedia` records in a loop. Each `create()` is auto-committed. If the 15th of 20 files fails, 14 records are committed. |

**SLO Impact:** Moderate. Partial writes could corrupt data consistency, requiring manual cleanup.

**Recommendations:**
1. Wrap `WordPressImporter::import` in `DB::transaction()`.
2. Wrap `PostController::update` orphan cleanup in `DB::transaction()`.
3. Wrap `SyncPostGalleryAction::execute` in `DB::transaction()`.
4. Use `DB::transaction()` for `uploadMediaBatch` -- or accept individual file failures (current behavior is documented as intentional via `updateOrCreate` idempotency elsewhere).

---

## 3. Queue / Job Reliability

### Configuration

`config/queue.php`:
- Default: `database` (jobs table)
- `retry_after`: 90s
- `failed` driver: `database-uuids` (good -- persists failed jobs)
- `after_commit`: `false` (all jobs dispatch immediately)

### Current State

No custom job classes found in `app/Jobs` or `app/Http/Jobs`. All async work is via:
1. **Scheduled commands** (in `bootstrap/app.php`):
   - `visitors:rollup` -- hourly
   - `posts:publish-scheduled` -- every minute
   - `visitors:purge` -- daily at 03:00
   - `integrations:sync-rss` -- hourly
   - `integrations:sync-sipp` -- every 30 min
   - `integrations:sync-youtube` -- every 6 hours
   - `database:backup` -- daily at 01:30
   - `posts:cleanup-temp` -- every 5 min

2. **Integration sync services** (RssSyncService, SippSyncService, YoutubeSyncService) catch errors and log to `IntegrationRun` table, then `throw $exception`.

**Findings:**

| Risk | Description |
|------|-------------|
| HIGH | Integration sync commands throw exceptions on failure. When run as scheduled tasks, a failed sync (e.g. SIPP site down) causes the Artisan process to exit with non-zero. This does not retry automatically. If `integrations:sync-sipp` fails every 30 min, the site continues running but SIPP schedule data goes stale. No circuit breaker. |
| MEDIUM | `QUEUE_CONNECTION=database` with `after_commit=false` means jobs dispatch before the DB transaction commits. If a job runs immediately and depends on the committed record, it may not find it. This is a common Laravel pitfall. |
| MEDIUM | No job monitoring/dashboard. Failed jobs are stored in `failed_jobs` table but not actively surfaced. |
| LOW | Scheduled commands run via `php artisan schedule:run` (cron). If the cron process dies or misfires, jobs may not run. No overlap protection (`withoutOverlapping()`) on any schedule. |

**SLO Impact:** Medium. External integration failures are silent to end users (homepage still serves cached data), but stale data is a reliability concern.

**Recommendations:**
1. Set `after_commit: true` for all queue connections in `config/queue.php` to ensure jobs only dispatch after DB transactions commit.
2. Wrap integration sync calls in try-catch that logs to `IntegrationRun` but does NOT re-throw, so the scheduler continues. Stale data is better than crashed scheduler.
3. Add `->withoutOverlapping()` to all scheduled commands to prevent overlap if a previous run is still executing.
4. Consider dispatching sync jobs instead of running them synchronously in commands. This provides retry semantics.

---

## 4. Cache Configuration

### Configuration

`config/cache.php`:
- Default: `CACHE_STORE=database` (in .env)
- Stores: `array`, `database`, `file`, `memcached`, `redis`, `dynamodb`, `octane`, `failover`

### Current State

```php
// HomepagePayload.php line 23
return Cache::remember('homepage:payload', 55, function (): array { ... });
```

Cache TTL: **55 seconds** (very short). This is refreshed on every write via observers:

```php
// AuditObserver.php and PostObserver.php
public function created(Model $model): void { Cache::forget('homepage:payload'); }
public function updated(Model $model): void { Cache::forget('homepage:payload'); }
public function deleted(Model $model): void { Cache::forget('homepage:payload'); }
```

**Findings:**

| Risk | Description |
|------|-------------|
| CRITICAL | 55-second TTL with cache invalidation on every model write means the homepage payload is almost never served from cache under active admin use. Every post update, menu change, or gallery edit triggers a full homepage rebuild (8+ DB queries). This creates a thundering herd under concurrent editing. |
| HIGH | `Cache::forget()` in observers fires on every model write. With 7 models observed (Post, Application, Menu, GalleryItem, CaseStatistic, Survey, User, Setting), bulk operations (WordPress import, collection updates) could invalidate the cache dozens of times per second. |
| MEDIUM | Using `database` cache driver in production. On SQLite local: database cache uses the same DB as the app (contention). On MySQL prod: fine, but Redis is defined and unused. |
| MEDIUM | No cache warming. After a `Cache::forget()`, the first request pays the full rebuild cost. |
| LOW | `CACHE_STORE=database` with no explicit `DB_CACHE_CONNECTION` means cache queries hit the same MySQL connection pool as the app, competing for connections under load. |

**SLO Impact:** HIGH for write-heavy workloads. Homepage payload under active admin editing will have elevated latency.

**Recommendations:**
1. Increase TTL to 300s (5 min) or higher. The `Cache::forget()` on writes already keeps data reasonably fresh for content that changes infrequently.
2. Remove `Cache::forget()` from observers for non-critical models (Setting, User). Only invalidate on Post, Menu, Gallery changes.
3. Consider using a dedicated cache tag or event coalescing to batch invalidations.
4. Switch prod cache to `redis` (already configured in `config/cache.php`).

---

## 5. Environment Configuration Validation

### Current State

`.env.example` documents all variables but no validation occurs at boot. `bootstrap/app.php` has no env validation.

**Findings:**

| Risk | Description |
|------|-------------|
| HIGH | `APP_KEY` is not validated. If unset or invalid, Laravel will generate one at runtime, causing session invalidation on every deploy. |
| HIGH | `LOG_LEVEL=debug` in `.env.example` default. If copied to production without change, DEBUG mode is enabled. `APP_DEBUG=false` is set, which is good, but `LOG_LEVEL` controls Monolog, which is separate. |
| MEDIUM | No validation for required DB credentials. If `DB_CONNECTION=mysql` but `DB_HOST` is wrong, the app starts but all requests fail. |
| MEDIUM | `REDIS_CLIENT=phpredis` in .env.example. If `phpredis` extension is not installed, Redis connections fail silently (falls back to array driver or fails). |
| LOW | `SANCTUM_STATEFUL_DOMAINS=localhost:3000` is hardcoded. This must be updated for prod. No validation warns if it still points to localhost. |

**SLO Impact:** Medium. Missing/wrong env vars cause silent failures at runtime rather than clear startup errors.

**Recommendations:**
1. Add an `AppServiceProvider::register()` env validator that checks: `APP_KEY` is set, `DB_*` vars are valid for the chosen connection, `LOG_LEVEL != 'debug'` in production.
2. Use Laravel's built-in `Env::enableSyntacticErrors()` only in local.
3. Add a `php artisan config:validate` command that checks critical env vars before deployment.

---

## 6. Migration Safety

### Current State

27 migration files covering: users, cache, jobs, posts, applications, gallery, menus, post_media, case_statistics, settings, surveys, visitor_events, visitor_stats, audit_logs, RSS, YouTube, SIPP schedules, integrations, imports, scan results, media files, collections, and recent expansions.

### Key Patterns

- All migrations use `up()` / `down()` pattern.
- Recent migrations (post-media consolidation) are complex multi-step operations.
- Migrations like `consolidate_post_media_table.php` are destructive (dropping old tables after copying data).
- Some migrations re-add columns that earlier migrations removed (e.g. `restore_sync_to_gallery_to_post_media.php` re-adds `sync_to_gallery` after it was dropped in consolidation).

**Findings:**

| Risk | Description |
|------|-------------|
| HIGH | `2026_04_15_000000_consolidate_post_media_table.php` drops `post_media_old` at the end of `up()`. If `down()` is ever run, the old table won't exist. No safeguard. |
| HIGH | Migrations with destructive operations (drop tables, drop columns) have no `->nullable()` transition first. A failed deploy rollback could lose data if `down()` runs without the data being re-migrated. |
| MEDIUM | No migration ordering enforcement. The `consolidate_post_media_table` runs after the original `post_media` creation but before the restore migration. Running `migrate:fresh` works; running `migrate` after a partial state could fail. |
| MEDIUM | No migration tests. `php artisan migrate` is tested manually. |
| LOW | Some migrations have large batch sizes (e.g. `add_fulltext_indexes.php` adds indexes to potentially large tables without `USE_NL` hints for MySQL). |

**SLO Impact:** Low direct impact. Migrations are run during deployment, not in production hot path. Risk is during deployment failures.

**Recommendations:**
1. For destructive migrations, add a `try-catch` in `down()` that handles the case where the table/column doesn't exist.
2. Add `DROP TABLE IF EXISTS` or `DROP COLUMN IF EXISTS` guards in `down()` methods.
3. Document the migration dependency chain in migration file comments.
4. Consider adding a pre-deployment checklist that includes a DB backup before running migrations.

---

## 7. File Storage Reliability

### Configuration

`config/filesystems.php`:
- Default: `local` (public disk)
- `throw: false, report: false` on all disks
- Symlink: `public/storage` -> `storage/app/public`

**Findings:**

| Risk | Description |
|------|-------------|
| HIGH | `throw: false` on all disks means `Storage::put()` failures do not throw exceptions. Uploaded files could silently fail to save, and the API would return success with a path that points to nothing. |
| HIGH | No atomic write pattern. Files are written directly to the target path. If the process dies mid-write, a partial file exists at the target path. |
| MEDIUM | No storage quota enforcement. An admin could upload files until disk is full. |
| MEDIUM | `UploadController` and `PostController::uploadMedia` store files without verifying the return value: `$path = $file->store($directory, $disk);` -- no check if `$path === false`. |
| MEDIUM | No S3/cloud fallback. Production uses local storage only. If the disk fails, there is no redundancy. |
| LOW | `storage:link` is not validated at startup. If the symlink is broken or missing, `/storage/*` URLs return 404. |

**SLO Impact:** Medium. Silent file upload failures could corrupt data (DB says file uploaded, but no file on disk).

**Recommendations:**
1. Set `throw: true` on the `public` disk in production, or explicitly check `Store::put()` return values.
2. Add `Storage::exists()` check after upload in `UploadController` and `PostController::uploadMedia`.
3. Implement a storage health check in the `/up` endpoint.
4. Consider configuring S3 as a failover disk.

---

## 8. Rate Limiting

### Configuration

```php
// AppServiceProvider::boot()
RateLimiter::for('api', function (object $request): Limit {
    return Limit::perMinute(60)->by($request->ip());
});

// routes/api.php
Route::middleware(['throttle:api', ...])   // 60/min per IP
Route::middleware('throttle:30,1')          // search endpoint
Route::middleware('throttle:10,1')          // visitor tracking
```

**Findings:**

| Risk | Description |
|------|-------------|
| MEDIUM | Rate limit is per IP, not per user/token. For authenticated routes, this means all admin users share the same 60/min limit on a shared IP (e.g. office NAT). This is too restrictive. |
| MEDIUM | Admin API routes (POST/PUT/DELETE) share the same 60/min limit as read operations. An admin bulk-importing posts could hit the limit on their own writes. |
| MEDIUM | No per-route rate limit differentiation. Upload endpoints (`/uploads/image`) share the API limit. A malicious actor could exhaust the upload limit. |
| LOW | No rate limit headers returned (`X-RateLimit-*`). Clients cannot adapt. |

**SLO Impact:** Low. Limits are generous enough that normal use won't hit them.

**Recommendations:**
1. Add per-user rate limiting for authenticated routes using `Limit::perMinute(60)->by($request->user()?->id ?: $request->ip())`.
2. Separate rate limits for read vs. write operations.
3. Add higher limits for upload endpoints or separate upload-specific limits.

---

## 9. Monitoring & Observability

### Current State

- **Logging:** Monolog stack with channels (single, daily, slack, papertrail, stderr, syslog, errorlog, null). Default: `stack` with `LOG_STACK=single` (single file).
- **Scheduled health check:** `/up` endpoint (Laravel default).
- **Audit logging:** All model mutations logged to `audit_logs` table via observers.
- **Integration run tracking:** All sync operations logged to `integration_runs` table with status, item count, error message.

**Findings:**

| Risk | Description |
|------|-------------|
| HIGH | `LOG_LEVEL=debug` in `.env.example`. If deployed with this setting, debug logs fill disk and expose internal paths. `APP_DEBUG=false` helps but `LOG_LEVEL` is independent. |
| HIGH | No alerting configured. `Log::channel('slack')` and `Log::channel('papertrail')` are defined but not wired to critical channels. Failed jobs, queue failures, and integration errors are logged to files only. |
| MEDIUM | No APM (Application Performance Monitoring). No distributed tracing. No custom metrics exported. |
| MEDIUM | No uptime monitoring for external dependencies (SIPP RSS feed, YouTube feed, WordPress import source). Only integration runs are tracked, but no alert fires when they fail repeatedly. |
| LOW | `HomepagePayload::make()` has no timeout protection. If one of the 8+ queries times out, the entire homepage fails with a 500. |

**SLO Impact:** High. Failures are detected by users, not monitoring.

**Recommendations:**
1. Set `LOG_LEVEL=warning` or `LOG_LEVEL=error` in production `.env`.
2. Configure Slack alerting for critical log levels.
3. Add a custom `/up` endpoint that checks DB, cache, and storage connectivity.
4. Wrap `HomepagePayload` queries in try-catch with fallback to return partial data.
5. Consider adding a dead man's switch: if `integrations:sync-*` fails N times consecutively, alert.

---

## 10. Graceful Degradation

### Current State

**HomepageController** calls `HomepagePayload::make()` which queries:
- Settings
- Navigation menus (with recursive children)
- Applications (3 queries: sidebar, homepage, count)
- Posts (3 topics, each with media eager-load)
- Case statistics
- Gallery items
- Surveys
- Visitor stats (4 separate queries)
- RSS items
- YouTube items
- SIPP schedules
- Integration run health

**Integration sync** commands (RssSyncService, SippSyncService, YoutubeSyncService) throw on failure.

**Findings:**

| Risk | Description |
|------|-------------|
| CRITICAL | `HomepagePayload` has NO try-catch. If ANY query fails (e.g. SIPP site down, RSS feed unreachable during cache rebuild), the entire homepage API returns 500. All users see an error. |
| CRITICAL | `Cache::remember` with 55s TTL means the homepage cache is almost always cold. Every request rebuilds the full payload synchronously. Under concurrent load, this creates DB stampedes. |
| HIGH | `HomepagePayload` makes 8+ separate queries. No query batching or eager loading optimization. |
| MEDIUM | Integration failures cause the exception to propagate to the scheduler (see Section 3). No partial success / stale-while-revalidate pattern. |
| MEDIUM | `SippSyncService::extractRows` uses HTML parsing (`DOMDocument`, `preg_replace`). If the SIPP site changes HTML structure, sync silently returns 0 items instead of alerting. |

**SLO Impact:** HIGH. Homepage is the most critical endpoint and has zero graceful degradation.

**Recommendations:**
1. Wrap `HomepagePayload::make()` in try-catch. On failure, try to return stale cached data (`Cache::get('homepage:payload') ?: $this->fallbackPayload()`).
2. Increase TTL to 300s+ to reduce rebuild frequency.
3. Add circuit breaker pattern: if SIPP sync fails 3 times, skip it for 1 hour.
4. Add schema validation for SIPP HTML parsing: if expected table structure is missing, throw and alert instead of silently returning empty.

---

## 11. Auth Security (Reliability Context)

### Current State

- Sanctum SPA auth with session driver: `database`
- `web` middleware on all API routes
- Role-based access: `admin_it`, `staff_humas`
- `RequireAdminRole` middleware: explicit null check, explicit role array

**Findings:**

| Risk | Description |
|------|-------------|
| LOW | Session stored in database. Expired sessions are not automatically cleaned up (no `SESSION_LIFETIME` garbage collection visible in config). `session.lottery: [2, 100]` means cleanup runs on ~2% of requests -- acceptable. |
| LOW | `SESSION_DRIVER=database` on SQLite local. Under high concurrency, session DB writes could contend with app queries. Fine for prod MySQL. |
| MEDIUM | No CSRF validation differences between API SPA and non-SPA routes. Uses `web` middleware everywhere, which is correct for SPA but adds overhead on every request. |

**SLO Impact:** LOW. Auth is well-structured.

---

## Risk Summary

| Category | Risk Level | Top Concern |
|----------|-----------|-------------|
| Exception Handling | MEDIUM | No custom API error responses |
| Database Transactions | HIGH | Partial writes in importers and cleanup ops |
| Queue / Jobs | HIGH | No retry, scheduler crashes on external failures |
| Cache Configuration | CRITICAL | 55s TTL + aggressive invalidation = thundering herd |
| Env Validation | HIGH | No boot-time validation, debug mode risk |
| Migration Safety | MEDIUM | Destructive migrations without rollback guards |
| File Storage | HIGH | `throw: false` = silent upload failures |
| Rate Limiting | MEDIUM | Per-IP limits too restrictive for admin NAT |
| Monitoring | HIGH | No alerting, no APM, no integration failure alerts |
| Graceful Degradation | CRITICAL | Homepage has zero fallback on any query failure |

---

## Recommended Action Items

| Priority | Action | Owner | Effort |
|----------|--------|-------|--------|
| P0 | Wrap HomepagePayload queries in try-catch; return stale cache on failure | dev | 2h |
| P0 | Increase HomepagePayload cache TTL from 55s to 300s | dev | 10min |
| P0 | Remove or reduce Cache::forget calls in observers | dev | 1h |
| P0 | Set LOG_LEVEL=warning in production, validate at boot | dev | 1h |
| P1 | Add DB::transaction to WordPressImporter, PostController update, SyncPostGalleryAction | dev | 2h |
| P1 | Set throw:true on storage disks; validate uploads | dev | 1h |
| P1 | Switch integration sync commands to NOT re-throw; log and continue | dev | 1h |
| P1 | Add withoutOverlapping() to all scheduled commands | dev | 30min |
| P1 | Add APP_KEY validation at boot; fail fast if missing | dev | 1h |
| P2 | Add per-user rate limiting for admin API | dev | 1h |
| P2 | Set after_commit=true on queue connections | dev | 30min |
| P2 | Add circuit breaker for external integrations | dev | 3h |
| P2 | Add custom /up health endpoint with dependency checks | dev | 2h |
| P3 | Switch prod cache to Redis | infra | 1h |
| P3 | Add S3 as failover storage | infra | 4h |
| P3 | Add Slack alerting for critical log levels | infra | 2h |

---

## What Went Well

- Structured `AuditObserver` and `AuditLogger` provide excellent audit trail for all mutations.
- `IntegrationRun` table tracks all sync operations with success/failure status and error messages.
- `ScanException` has well-structured error codes (1001-1006) for the scan command system.
- Rate limiting is configured on all API routes (60/min per IP), with stricter limits on sensitive endpoints (search: 30/min, visitor: 10/min).
- `failed_jobs` table with `database-uuids` driver ensures failed queue jobs are persisted.
- `RequireAdminRole` middleware has explicit null checks and role validation.
- Test coverage (66 tests, 286 assertions) provides regression safety.
- Migrations use `updateOrCreate` patterns in sync services (idempotent).
- Setting model with `publicMap()` provides centralized feature toggles for integrations.