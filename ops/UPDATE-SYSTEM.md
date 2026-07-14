# Web CMS cPanel Update System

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
APP_VERSION=1.3.2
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

## Frontend on cPanel

Preferred: cPanel Node.js App supports Next.js standalone.

The package ships `frontend/server.js` from `.next/standalone`.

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
