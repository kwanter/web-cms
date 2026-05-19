# cPanel-Compatible Update System Plan

Goal: Replace VPS/systemd updater assumptions with cPanel-safe package updates.

Architecture: GitHub Actions builds a cPanel release ZIP/TAR. Admin downloads from GitHub, verifies checksum, backs up DB/files, extracts to a staging dir inside hosting account, copies files into configured backend/frontend paths, runs Laravel deploy commands, and marks update complete. No systemd. No root. No `/var/www`. No symlink requirement unless host supports it.

## cPanel Constraints

- No `systemctl`.
- Symlink support may be limited.
- Node.js app may or may not exist.
- PHP can usually run Artisan via terminal/cron.
- File writes allowed only under account home.
- Frontend options:
  - A: cPanel Node.js App supports Next standalone → upload `.next/standalone` and restart Node app manually/from cPanel API if available.
  - B: no Node.js App → frontend must be static/exportable or hosted elsewhere. Current Next app has dynamic routes/API dependencies, so Node app support is preferred.

## Required Config Changes

Use cPanel paths:

```env
UPDATER_ENABLED=false
UPDATER_DRIVER=cpanel
UPDATER_BASE_PATH=/home/CPANEL_USER/web-cms
UPDATER_BACKEND_PATH=/home/CPANEL_USER/web-cms/backend
UPDATER_FRONTEND_PATH=/home/CPANEL_USER/web-cms/frontend
UPDATER_STAGING_PATH=/home/CPANEL_USER/web-cms/storage/app/updates/staging
UPDATER_BACKUP_PATH=/home/CPANEL_USER/web-cms/storage/app/updates/backups
UPDATER_BACKUP_COMMAND="php artisan database:backup"
UPDATER_NODE_RESTART_COMMAND=
```

`UPDATER_NODE_RESTART_COMMAND` optional. If cPanel exposes a Node restart command/API, set it. Otherwise updater shows "restart frontend from cPanel UI".

## Implementation Adjustments

### Backend

1. Add `UPDATER_DRIVER=cpanel` config.
2. Replace `ReleaseInstaller` with driver-aware installer:
   - `CpanelReleaseInstaller`
   - `VpsReleaseInstaller` optional, but not default
3. cPanel installer flow:
   - extract artifact to staging
   - verify artifact dirs
   - backup current changed dirs/files
   - copy backend files over existing backend path excluding `.env`, `storage`, `public/storage`
   - copy frontend built standalone over frontend path if Node app supported
   - run backend deploy commands:
     - `php artisan down --secret=...` best-effort
     - `php artisan migrate --force`
     - `php artisan optimize:clear`
     - `php artisan config:cache`
     - `php artisan route:cache`
     - `php artisan view:cache`
     - `php artisan event:cache`
     - `php artisan storage:link` best-effort
     - `php artisan queue:restart`
     - `php artisan up`
   - run optional `UPDATER_NODE_RESTART_COMMAND`
   - if no restart command, mark `frontend_restart_required=true`
4. Rollback:
   - restore file backup copy
   - restore DB backup manually or via configured restore command only if configured
   - no symlink rollback assumption

### Frontend

1. Keep `/cms/dashboard/system-updates`.
2. Add warning if driver is cPanel:
   - "Frontend restart may require cPanel Node.js App restart."
3. Show `frontend_restart_required` when backend says so.
4. Do not mention systemd.

### GitHub Package

Package must include:

```text
backend/        Laravel app with vendor
frontend/       Next standalone output
manifest.json
```

For cPanel Node.js App, `frontend/server.js` must be at expected app startup path.

### Ops Docs

Replace VPS docs with cPanel docs:
- `ops/CPANEL_UPDATE_SYSTEM.md`
- update `ops/UPDATE-SYSTEM.md`
- remove systemd as required path; mention optional only for VPS.

## Verification

Local:
- Backend updater API tests pass.
- cPanel installer unit test uses temp dirs and verifies copy/exclude rules.
- `bun run build` passes.
- route/config cache passes.

Staging cPanel:
1. Upload initial app manually.
2. Set `UPDATER_ENABLED=true`, `UPDATER_DRIVER=cpanel`.
3. Run Check Update.
4. Run Install Update.
5. Confirm backend updated.
6. Restart Node app from cPanel if required.
7. Confirm frontend updated.
8. Test rollback on staging.

## Immediate Refactor Needed From Current Implementation

Current implementation contains VPS assumptions:
- `/var/www/web-cms`
- `systemctl restart web-cms-frontend`
- symlink `current -> releases/version`
- systemd docs

Refactor before production use on cPanel.
