# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.3.1] - 2026-07-10

### Fixed
- **Mobile menu display (cascade conflict):** `globals.css` defined `.site-header__mobile-menu` twice. An unscoped right-side drawer (`position: fixed; right: 0; width: min(320px, 85vw); background: var(--surface)`, light cream) overrode the intended `@media (max-width: 768px)` full-width dark-red dropdown (`position: absolute; top: 100%; left/right: 0; background: #5a0e0e`) by cascade order, producing the broken narrow light drawer seen on phones. Removed the unscoped duplicate block, its `slideInRight` keyframes, and the orphan unscoped `.nav-link::after` underline it shipped with. No JSX changes.

## [1.3.0] - 2026-07-09

### Added
- **SIPP rolling-window sync (T1–T5):** typed SIPP parse result with confidence gate + date-match; rolling-window sync, aggregate IntegrationRun, lock, and public window; admin sync endpoint + IntegrationRunResource meta + TS types; dashboard sync actions with partial status. Deterministic tie-breaker for latest IntegrationRun ordering.
- **`public_html-all-in` cPanel layout (`--layout public-html`):** for cPanel hosts that force all files under `public_html/` and offer no Terminal/SSH or subdomain docroots. Ships `public-html-index.php` as the Laravel front controller, with `src/.htaccess` denying direct access. `migrate.php` auto-detects the `src/` subdirectory.
- **No-Terminal first-install path surfaced:** `CPANEL_DEPLOYMENT.md` §7 split into 7a (Terminal/SSH) and 7b (browser bootstrap via `migrate.php`); `cpanel-package.sh` upload checklist labels the public-html layout as the no-Terminal path.
- **WordPress import:** resume controls + production runbook; referenced-media deletion protection; posts-only media queue; retryable post imports; hardened media localization.
- `ops/scripts/setup-github-mcp.sh` — GitHub MCP server setup script + docs.
- Real SIPP HTML fixtures captured for the sync test suite.

### Fixed
- `sipp sync` test now freezes time to match the fixture date (was flaky).
- `runWithLock` throwable finalization + fillable audit columns (T2 amend).
- `analyze-rest` sample posts table scalarized.

## [1.2.0] - 2026-06-23

### Changed
- App timezone UTC → `Asia/Makassar` (WITA, +08:00). Scheduled publishes, backups, visitor rollups now fire at correct local time for the East Kalimantan court. (CP-B01)
- Default log channel `single`/`stack` → `daily` (14-day rotation) to prevent disk-quota exhaustion on cPanel shared hosting. (CP-B02)
- Removed `storage:link` from `ReleaseInstaller::installForCpanel` AND the sibling `ops/scripts/cpanel-deploy.sh` first-deploy script. The cPanel design uses `PUBLIC_DISK_ROOT` (a real directory); symlinks are unsupported on the target host. (CP-B03)
- Release workflow forbidden-file regex broadened: now covers all `.env*` variants (except `.env.example`, whitelisted), `.envrc`, `.git/`, `.ssh/`, `storage/app/private/`, `storage/logs/*.log`, TLS/SSH key material (`*.pem`, `*.key`, `id_rsa*`), `phpunit.xml`, dev tooling. POSIX ERE-compliant. (CP-P03)
- In-app updater: requested version is now enforced (admin clicking "install 1.5.0" actually gets 1.5.0); manifest JSON parse is strict (`JSON_THROW_ON_ERROR`); downloader rejects non-GitHub hosts and HTTP redirects (`withoutRedirecting()`, host allowlist = `github.com`, `api.github.com`, `objects.githubusercontent.com`). (CP-P04)
- cPanel release package now includes `composer.json` and `composer.lock` (was previously excluded) so on-server `composer install` is possible if `vendor/` is ever incomplete. (CP-P01)
- `cpanel-package.sh` rsync excludes strengthened: `storage/logs/`, `storage/app/public/`, `storage/app/private/` are now excluded as directories (not just contents).
- `MediaFileController::store()` falls back to `'public'` disk (not `'local'`) if `FILESYSTEM_DISK` is unset. Closes silent-404 path on cPanel.
- Frontend dead code removed: `frontend/src/lib/honcho.ts` + `honcho-dev-memory.ts` (instantiated a `@honcho-ai/sdk` client at module load, imported by nothing) and the `@honcho-ai/sdk` dependency itself. (CP-F01)

### Added
- `ops/scripts/cpanel-preflight.sh` — cPanel-specific deploy gate. Validates PUBLIC_DISK_ROOT, database drivers, APP_DEBUG/ENV/KEY, DB_CONNECTION=mysql, API_SHARED_SECRET length, SESSION_SECURE_COOKIE, UPDATER_ENABLED, LOG_CHANNEL=daily, timezone=Asia/Makassar, no storage:link. (CP-O01)
- `cpanel-preflight` documented in `DEPLOYMENT.md` as the cPanel deploy gate. Legacy VPS scripts (`config-audit.sh`, `env-validator.sh`, `mysql-health-check.sh`) explicitly documented as NOT for cPanel.
- `ops/cpanel.env.template` documents 8 previously-undocumented env() vars: `APP_VERSION`, `FRONTEND_APP_URL`, `TRUSTED_PROXIES`, `UPDATER_CHANNEL`, `UPDATER_DOWNLOAD_TIMEOUT`, `UPDATER_PROCESS_TIMEOUT`, `UPDATER_QUEUE`, `BACKUP_RETENTION_DAYS`. (CP-O02)

### Verified clean
- All 9 scheduled jobs WITA-safe (zero UTC assumptions, zero `setTimezone('UTC')`, zero `gmdate()`). Storage and comparison timezones are consistent. (CP-B04)
- Session/cache/queue tables present (sessions, cache, cache_locks, jobs, job_batches, failed_jobs). Fresh `migrate:fresh` smoke test clean. (CP-B05)
- Filament respects `PUBLIC_DISK_ROOT`. Every `FileUpload`/`ImageColumn` uses `disk('public')` explicitly. (CP-B06)
- Release workflow test gate: `package` job has `needs: [backend-test, frontend-test]`. No `continue-on-error` or skippable `if:`. Both `workflow_dispatch` and tag pushes honor the gate. (CP-P02)
- Shell injection allowlist complete. `ALLOWED_NODE_RESTART_COMMANDS` (empty) + `ALLOWED_BACKUP_COMMANDS` use `hash_equals` constant-time comparison. `Process` invoked with argv arrays (no `fromShellCommandline`). (CP-P05)
- Frontend standalone build path: `output: "standalone"` → `.next/standalone/server.js` → flattened to `frontend/server.js` in package. Docs say "Startup file: server.js". Smoke test boots, returns HTTP 200. (CP-F03)
- Frontend lockfile hygiene: `bun.lock` (current text format) ships correctly. CI uses `--frozen-lockfile` in all 3 workflows. (CP-F04)
- DEPLOYMENT.md and CPANEL_DEPLOYMENT.md consistency + cron entry documentation. (CP-O03, CP-O04)

### Known issue (deferred)
- **CP-F02-1**: `frontend/src/lib/cms-client.ts` is imported by 3 client components (`jadwal-sidang-widget.tsx`, `rss-sidebar-widget.tsx`, `rss-widget.tsx`). No active leak (the shared secret is NOT `NEXT_PUBLIC_`-prefixed so it's absent from the browser bundle), but the signing module is reachable from client code. These widgets fail at runtime in the browser today (they call `getJadwalSidang`/`getRssFeed` which require a signed request). The correct fix is to refactor the widgets to fetch via internal Next.js API routes and add `import "server-only"` to `cms-client.ts`. Deferred as a follow-up because it requires API route scaffolding beyond a deploy-readiness audit.

### Documentation
- `docs/superpowers/specs/2026-06-23-cpanel-production-readiness-audit-design.md` — design
- `docs/plans/2026-06-23-cpanel-production-readiness-audit.md` — implementation plan
- `docs/audit-2026-06-23/{backend,pipeline,frontend,ops}-summary.md` — per-area findings
- `docs/audit-2026-06-23/REPORT.md` — closeout

## [1.1.2] - 2026-06-22

### Changed
- CI: release workflow now runs backend and frontend test jobs before packaging; the package job fails if either test job fails

## [1.1.1] - 2026-06-22

### Fixed
- CI: Backend Pint check failing on `tests/Feature/Updater/PrivateRepoInstallPathTest.php` due to inline FQCNs instead of `use` imports
- CI: Drop Node.js 20 from Frontend CI matrix (deprecated on GitHub Actions runners, Next.js 16 needs 22+)
- CI: Add least-privilege `permissions` blocks to Backend and Frontend workflows
- CI: Remove dead `if command -v bun / else npm` fallback branches in Frontend CI (setup-bun always installs bun)

## [1.1.0] - 2026-06-21

### Added
- Updater: Release notes display, auto-check cron, private repo guidance
- WordPress import: preserve sticky flag in import mapping meta
- WordPress import: queued media import job with admin dispatch endpoint
- WordPress import: promote first inline image to featured when WP has no featured media
- WordPress import: import WordPress pages as post_type=page
- WordPress import: preserve multiple categories and tags per post
- Visitors: yearly stat and admin analytics with date range and chart breakdown
- cPanel release packaging: tar + zip artifacts with SHA256, manifest.json, version normalization, forbidden file scan
- Release workflow: tag and manual dispatch with draft/prerelease flags

### Fixed
- API: return 404 from MediaFileController download when file missing
- Auth: restrict menu, case statistic, and application admin routes to admin_it
- UI: stack Home sidebar on mobile and bump ghost button touch target
- Deps: bump guzzlehttp/guzzle and guzzlehttp/psr7 (CVE-2026-55766, CVE-2026-55767)
- CI: add year field to test fixtures for VisitorStats type
- CI: release workflow package verification (tar -O placement, PACKAGE var for CHECKSUM)

## [1.0.0] - 2026-03-29

### Added
- Initial release of PN Tanah Grogot Web CMS
- Laravel 12 backend with Filament admin panel
- Next.js 16 frontend with TypeScript
- Headless CMS architecture
- Public API with 14 endpoints
- Visitor tracking and statistics
- Integration with SIPP, RSS feeds, YouTube
- Case statistics visualization
- Survey results display
- Audit logging for admin actions
- WordPress migration tools

### Security
- Admin authentication via NIP + password
- Role-based access control (Admin IT, Staff Humas)
- Daily automated database backups
- Signed URLs for preview routes
- Input validation on all endpoints
