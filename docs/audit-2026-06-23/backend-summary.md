# Backend area summary — cPanel production-readiness audit 2026-06-23

Branch: `fix/audit-2026-06-23-backend`
Lens: Does this block or risk a successful deploy to cPanel shared hosting via the in-app updater (no SSH/terminal)?

## Fixed

| ID | Severity | Finding | Commit |
|----|----------|---------|--------|
| CP-B01 | Critical | Timezone UTC → `Asia/Makassar` (WITA). Scheduled publishes, backups, visitor rollups now fire at correct local time. | `b17f43c` |
| CP-B02 | High | Default log channel `single`/`stack` → `daily` (14-day rotation). Prevents disk-quota exhaustion on shared hosting. | `7263803` |
| CP-B03 | Medium | Removed `storage:link` from cPanel installer + sibling `cpanel-deploy.sh`. Design uses `PUBLIC_DISK_ROOT`; the call was misleading and harmful on symlink-capable hosts. | `fb49094` |
| CP-B07 | Medium | `MediaFileController::store()` fell back to `local` disk if `FILESYSTEM_DISK` unset → uploads land non-web-served, URL 404s. Hardened to `public` fallback. | `260e600` |
| CP-B08 | Low | `ops/cpanel.env.template` omitted `CACHE_STORE` (relied on config default). Added explicit `CACHE_STORE=database`. | `260e600` |

## Verified clean (no code change needed)

| ID | Check | Result |
|----|-------|--------|
| CP-B04 | Scheduled jobs WITA-safe | ✅ All 9 scheduled commands (`posts:publish-scheduled`, `database:backup`, `visitors:rollup`, `visitors:purge`, `posts:cleanup-temp`, `updater:auto-check`, `integrations:sync-{rss,sipp,youtube}`) use `now()`/`today()` — zero UTC assumptions, zero `setTimezone('UTC')`, zero `gmdate()`. Storage and comparison timezones are consistent. |
| CP-B05 | DB drivers + session/cache/queue tables | ✅ Session/cache/queue config defaults all `database`. Migrations present: `sessions` (in users migration), `cache`+`cache_locks`, `jobs`+`job_batches`+`failed_jobs`. Fresh `migrate:fresh` smoke test clean. No Redis/Memcached/Supervisor dependency. |
| CP-B06 | Filament respects `PUBLIC_DISK_ROOT` | ✅ Every Filament `FileUpload`/`ImageColumn` uses `disk('public')` explicitly. No app-level `config/filament.php` override. `public` disk `root` = `env('PUBLIC_DISK_ROOT', ...)`. Guarded by `CpanelInstallerNoStorageLinkTest`. |

## Delta vs March scan

- **HIGH-001** (public rate limiting): already fixed — `routes/api.php:179` uses `throttle:public-read` + per-route `throttle:30,1` (search) / `throttle:10,1` (visitors). March finding was stale.
- **HIGH-004** (N+1 query risks): performance, not cPanel-deploy scope. Logged as follow-up.

## Test gate (G1–G3)

- Backend tests: **246 passed (912 assertions)** — baseline was 241; +5 new regression tests (2 timezone, 2 logging, 1 storage:link).
- Pint: **349 files clean** (was 346; +3 new test files).
- PHPStan: pre-existing internal Larastan tooling crashes only (not code findings); unchanged by this audit.

## Commits on branch

```
260e600 fix(admin): harden upload disk fallback; document CACHE_STORE in cPanel template
fb49094 fix(updater): remove storage:link from cPanel installer and deploy script
7263803 fix(logging): default to daily rotation to prevent disk-quota exhaustion
b17f43c fix(config): set app timezone to Asia/Makassar (WITA)
```
