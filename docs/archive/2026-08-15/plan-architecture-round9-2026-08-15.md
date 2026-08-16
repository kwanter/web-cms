# Plan: Architecture Round 9 — prod visibility, restore drill, media refactor (2026-08-15)

> EXECUTED 2026-08-15 — HEAD ed75d66. T1 ✅ (Sentry live, captureException
> API fix — the old wiring would itself throw under SDK 4.x). T2 SKIPPED by
> user decision (restore drill deferred; revisit when backup confidence is
> questioned). T3 PR1 ✅ (MediaUploadAction). T4 ✅ (AdminRouteAuthMatrixTest,
> 104 routes). T5 ✅ (invalidator docblock). T6 ✅ (plans archived + dedupe
> fixed). PR2/PR3 (Replace/Trash actions) remain optional follow-ups.

> EXECUTED 2026-08-15 — HEAD ed75d66. T1 ✅ (Sentry live, captureException
> API fix — the old wiring would itself throw under SDK 4.x). T2 SKIPPED by
> user decision (restore drill deferred; revisit when backup confidence is
> questioned). T3 PR1 ✅ (MediaUploadAction). T4 ✅ (AdminRouteAuthMatrixTest,
> 104 routes). T5 ✅ (invalidator docblock). T6 ✅ (plans archived + dedupe
> fixed). PR2/PR3 (Replace/Trash actions) remain optional follow-ups.

Source: post-round-8 architecture review, findings 1-7. WordPress importer
KEPT AS IS (user decision — gate stays, code stays, tests stay).

## Tasks

### Task 1 — Production error tracking (Sentry) (half day)
sentry-laravel installed, reportable wired in bootstrap/app.php, but no DSN
anywhere — prod errors currently invisible.
- Create Sentry project (sentry.io, self-host alternative: note in ops).
- Add SENTRY_LARAVEL_DSN to backend/.env.example (empty default).
- Add `sentry` channel to config/logging.php stack? — NO: keep reportable-only
  (current bootstrap wiring captures exceptions; do not double-report).
- Verify config path: php artisan sentry:test (ships a test event).
- Ops doc: ops/ENVIRONMENT.md — add DSN env var entry.
- Gate: `SENTRY_LARAVEL_DSN= real-DSN php artisan sentry:test` returns
  event-received confirmation. Commit config/example only, never the DSN.

### Task 2 — Backup restore drill (2h first, then quarterly 30min)
- Restore latest nightly backup (ops/BACKUP-RESTORE.md) into scratch DB
  (local MySQL or sqlite file).
- Verify: row counts per table vs prod query, media files present under
  storage/app/public, checksum sample of 3 random media files.
- Record results in docs/audit-2026-08-15/restore-drill.md.
- If drill fails: file findings, stop, report — do not silently patch runbook.
- Note the cPanel proc_open failure mode: database:backup shells out to
  mysqldump via Symfony Process; on proc_open-disabled hosts it records the
  failure in last-run.json — verify operator checks that file after this drill.

### Task 3 — MediaFileService split (multi-PR, one action per PR)
492 LOC, 9 DB::transaction calls in one class. Split into single-purpose
actions, each owning ONE transaction boundary:
- PR1: MediaUploadAction (upload + validate + store + first MediaFile row).
- PR2: MediaReplaceAction (swap file content, keep row + id + relations).
- PR3: MediaTrashAction (soft-delete + scheduled purge hookup).
- Each PR: move code, no behavior change, controller call-site updated,
  existing MediaFileService tests still green (they test outcomes not class).
- Defer PRs 2-3 if MediaFileService churn is low; do not batch.

### Task 4 — Admin route auth matrix tests (mechanical, bounded)
No controller-level coverage of failure modes (403 role tiers, 422 validation)
for the 19 admin controllers.
- One test file: backend/tests/Feature/Api/V1/Admin/AdminRouteAuthMatrixTest.php
- For each admin route: unauthenticated → 401; staff_humas on admin_it-only
  route → 403; admin_it → not-401/403 (route reached).
- Loop over route list programmatically (Route::getRoutes() filtered to
  v1/admin) instead of hand-writing 19×N cases.
- Skip write-path 422 validation cases (unbounded) — route matrix only.

### Task 5 — Cache invalidation decision (document, do not change)
PublicCacheInvalidator bumps a global version counter → every write flushes
all public surfaces. Suspected reason: cache tags unsupported on file/database
drivers (cPanel constraint).
- Verify prod CACHE_STORE (ops/ENVIRONMENT.md or cPanel .env).
- If file/database: correct trade — add docblock to PublicCacheInvalidator
  explaining WHY version-counter (driver constraint) and the upgrade path
  (redis/memcached → tag-scoped invalidation).
- If redis: file a round-10 task to switch to tags.

### Task 6 — Archive completed plan files (5 min)
- git mv plan-architecture-round7/8-2026-08-15.md plan-dependabot-sweep-…
  plan-search-fulltext-removal-… → docs/archive/2026-08-15/ (with executed notes).

## Order
1 → 4 → 6 → 2 → 3 (PR1 first) → 5. Tasks independent; 2 and 5 need no code.

## Gates
- Task 1: sentry:test event received (manual verify).
- Task 4: composer test green; new matrix test passes on sqlite+mysql CI legs.
- Task 3 PR1: pint + phpstan + composer test + existing media tests green.
- CI both legs green on final push.

## Delegation
- Implementer: me (Tasks 1, 3-PR1, 4, 5, 6).
- tester: review Task 4 matrix for gaps (missing routes, wrong expectations).
- auditor: diff review before push (Task 1 secrets hygiene, Task 4 coverage).

## Explicitly out of scope
- WordPress importer: KEPT AS IS (decision 2026-08-15). No deletion, no
  extraction, no test removal. The WORDPRESS_IMPORT_ENABLED gate remains.
- cms-types codegen: still deferred from rounds 7-8 (next sprint).