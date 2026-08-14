# Web CMS cPanel Update System

## Ownership Decision (2026-08-12, D1)

**Updater V2 (`backend/app/Services/Updater/V2/`, ~11.8k LOC) is committed,
owned infrastructure.** V1 (legacy in-place install/rollback) is **retired** —
gated behind `UPDATER_LEGACY_ENABLED=false`/`UPDATER_V2_ENABLED=true` and
fails closed (see `ReleaseInstaller` / `RollbackManager` gates).

Maintenance rules:
- **No new parallel deployment paths.** Protocol-2 combined packages only.
- **No V1 re-enablement** without a written decision reversing D1.
- Any V2 change must keep the `FrontendOperationService` +
  `ReconcilePhase` + `NonceAuthority` test triads green (they exist).
- Do not grow V2 casually; the crash-recovery/journal machinery exists for
  cPanel rename windows, not for new features.

## Overview

The updater is designed for cPanel hosting. It installs GitHub Release packages from the admin dashboard without SSH/manual file replacement.

Flow:

1. Admin IT opens `/cms/dashboard/system-updates`.
2. Laravel checks latest GitHub Release.
3. Laravel downloads package + checksum.
4. Laravel verifies SHA256.
5. Laravel extracts package to staging.
6. Laravel backs up current backend/frontend folders.
7. Laravel copies package files into cPanel app paths.
8. Laravel runs Artisan deploy commands.
9. If no Node restart command is configured, admin restarts Node.js App from cPanel UI.

## GitHub Release Assets

Required assets:

```text
web-cms-{version}.tar.gz
web-cms-{version}.sha256
manifest.json
VERSION
```

The authoritative package builder is:

```bash
bash ops/scripts/cpanel-package.sh 1.2.3
```

The tarball extracts directly to:

```text
backend/
frontend/
ops/
manifest.json
```

First test path: run the GitHub workflow manually and create a draft prerelease:

```bash
gh workflow run release.yml -f version=0.0.1-test -f draft=true -f prerelease=true
```

Draft releases are not returned by GitHub `/releases/latest`, so production updater will not install them. Publish the draft only after the workflow package/assets look correct.

Stable release path:

```bash
git tag v1.2.3
git push origin v1.2.3
```

Tag pushes create a published release for the updater.

## cPanel Env

Backend `.env` example:

```env
# APP_VERSION — leave unset; the updater reads the VERSION file shipped in
# the release package (single source of truth).
UPDATER_ENABLED=true
UPDATER_DRIVER=cpanel
UPDATER_GITHUB_REPO=kwanter/web-cms
UPDATER_GITHUB_TOKEN=
UPDATER_BASE_PATH=/home/CPANEL_USER/web-cms
UPDATER_BACKEND_PATH=/home/CPANEL_USER/web-cms/backend
UPDATER_FRONTEND_PATH=/home/CPANEL_USER/web-cms/frontend
UPDATER_STAGING_PATH=/home/CPANEL_USER/web-cms/backend/storage/app/updates/staging
UPDATER_BACKUP_PATH=/home/CPANEL_USER/web-cms/backend/storage/app/updates/backups
UPDATER_BACKUP_COMMAND="php artisan database:backup"
UPDATER_NODE_RESTART_COMMAND=
UPDATER_SMOKE_BASE_URL=https://your-domain.test
UPDATER_SMOKE_PATHS=/api/v1/health,/admin/login
```

For private repos, set `UPDATER_GITHUB_TOKEN` to a read-only GitHub token.

## Mandatory Runtime Requirements

These are release-blocking installation requirements, not optional.

### 1. Queue worker cron

Without a queue worker, updater/import jobs sit in the `jobs` table forever.
No Supervisor on cPanel — use cron fallback. All three queues must be listed:

```cron
* * * * * cd /home/CPANEL_USER/web-cms/backend && /usr/local/bin/php artisan queue:work --queue=default,updates,imports --stop-when-empty --tries=3 --timeout=900 >> /home/CPANEL_USER/logs/web-cms-queue.log 2>&1
```

Set `DB_QUEUE_RETRY_AFTER=1200` in `.env` — strictly greater than
`--timeout` to prevent premature re-release of a still-running job.

### 2. Cutover nonce-phrase handling

The Filament CutoverControl page issues a human-readable confirmation phrase
(`NODE UP CUTOVER <version> <frontend_build> <backend_checksum_short> <nonce>`)
that the `admin_it` operator must submit to authorize activate/cutover/rollback.

Mandatory handling rules:

- The phrase authorizes a destructive cutover — treat it like a one-time
  credential. Never store it in `.env`, git, chat logs, or support notes.
- Copy it exactly, including the `NODE UP` prefix; it is matched verbatim.
- Single-use: a consumed phrase cannot authorize a new operation. A rejected
  submission increments the nonce throttle and may invalidate the live
  challenge — request a fresh phrase rather than retrying.
- Resume of the *same* in-flight operation re-uses the already-consumed
  phrase; do not issue a new one for the same operation.

## Frontend on cPanel

Preferred: cPanel Node.js App supports Next.js standalone.

The package ships `frontend/server.js` from `.next/standalone`.

> **Upgrade note (A4):** `frontend/server.js` is a hand-rolled standalone
> bootstrap — it inlines the serialized `nextConfig` as a JSON literal and
> calls `next/dist/server/lib/start-server` directly. The call signature is
> version-locked to Next.js internals. On every Next.js **major** upgrade,
> verify `server.js` still matches the current `start-server` signature
> (build + smoke test the standalone artifact before release).

If cPanel does not provide a CLI restart command, leave:

```env
UPDATER_NODE_RESTART_COMMAND=
```

Then after install, the UI shows:

```text
Frontend restart required. Restart Node.js App dari cPanel.
```

If cPanel provides a restart command, set it:

```env
UPDATER_NODE_RESTART_COMMAND="cloudlinux-selector restart --json --interpreter nodejs --app-root /home/CPANEL_USER/web-cms/frontend"
```

Exact command depends on host.

## Copy Rules

Backend copy excludes:

```text
.env
storage/
public/storage
```

This preserves production secrets, user uploads, logs, cache, sessions, and storage symlink.

Frontend copy overwrites the configured frontend app path.

## Artisan Commands During Install

Best-effort:

```bash
php artisan down
php artisan migrate --force
php artisan optimize:clear
php artisan config:cache
php artisan route:cache
php artisan view:cache
php artisan event:cache
php artisan queue:restart
php artisan up
```

`down`, `event:cache`, `queue:restart`, and `up` are non-fatal best-effort commands. `storage:link` is intentionally NOT run — the cPanel design uses `PUBLIC_DISK_ROOT` (a real directory inside the document root), so symlinks are neither needed nor supported on the target host.

## Admin UI

Open:

```text
/cms/dashboard/system-updates
```

Role required: `admin_it`.

## Safety Gates

- disabled unless `UPDATER_ENABLED=true`
- admin_it-only API
- checksum required
- one update at a time via cache lock
- backup copy before file overwrite
- DB backup command supported
- no systemd required
- no symlink required

## Rollback

cPanel rollback is file-copy based, not symlink based.

Current implementation creates file backups in:

```text
UPDATER_BACKUP_PATH/{update_id}/backend
UPDATER_BACKUP_PATH/{update_id}/frontend
```

If a migration changed DB incompatibly, restore DB from the backup created by `UPDATER_BACKUP_COMMAND`.
