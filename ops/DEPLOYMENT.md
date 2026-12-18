# Deployment Runbook

Default target: cPanel shared hosting with Laravel backend + Next.js standalone frontend.

This project is not PHP-only/static-only:

- Backend: Laravel 12 API + Filament admin, document root must be `backend/public`.
- Frontend: Next.js 16 `output: "standalone"`, requires cPanel Node.js Application support.
- If cPanel has no Node.js Application feature, keep Laravel on cPanel and host frontend on Vercel/VPS/other Node-capable hosting.

Detailed cPanel guide: `ops/CPANEL_DEPLOYMENT.md`.
In-app updater guide: `ops/UPDATE-SYSTEM.md`.

For the current topology, use the [CMS origin isolation cutover](CPANEL_DEPLOYMENT.md#cms-origin-isolation-cutover).
The operator confirmed `SESSION_DRIVER=file`; `backend/.env` is the source of
truth. Independent approval is required before production configuration changes,
session revocation, DNS updates, or deployment. Earlier test-host paths below
describe installation directories, not an approved production origin.

## Recommended cPanel domain layout

Use split domains/subdomains:

```text
https://pn-tanahgrogot.go.id/        -> shared Next.js frontend Node app
https://admin.pn-tanahgrogot.go.id/  -> same Next.js app/root/process
https://api.pn-tanahgrogot.go.id/    -> Laravel backend public dir
https://admin-api.pn-tanahgrogot.go.id/admin -> Filament admin
```

The frontend lives in `public_html/test.pn-tanahgrogot.go.id` as a cPanel subdomain
document root running as a Node.js Application (Setup Node.js App).
The backend API uses a separate subdomain pointing to `backend/public`.

Note: No SSH and no symlinks available on this hosting. Media uploads use a real directory
inside the backend document root via `PUBLIC_DISK_ROOT` env var instead of `storage:link`.

## Required cPanel features

- PHP 8.3 preferred; PHP 8.2 minimum
- MySQL database
- Composer on server, or ability to upload prebuilt `vendor/`
- Cron Jobs
- Node.js Application / Setup Node.js App, Node 22+ recommended
- No SSH required; deploy via `/cms/dashboard/system-updates` or cPanel File Manager upload
- No symlinks required; media storage uses real directory via `PUBLIC_DISK_ROOT`
- Ability to set backend document root to `/home/CPANEL_USER/web-cms/backend/public`
- Ability to set Node app env vars

## Initial cPanel provisioning

1. Create MySQL DB + user in cPanel.
2. Upload backend to:

```text
/home/CPANEL_USER/web-cms/backend
```

3. Point backend subdomain document root to:

```text
/home/CPANEL_USER/web-cms/backend/public
```

4. Create `storage` directory inside backend public dir (real directory, no symlink):

```text
/home/CPANEL_USER/web-cms/backend/public/storage
```

Create subdirectories as needed:

```text
/home/CPANEL_USER/web-cms/backend/public/storage/posts
/home/CPANEL_USER/web-cms/backend/public/storage/pages
/home/CPANEL_USER/web-cms/backend/public/storage/gallery
/home/CPANEL_USER/web-cms/backend/public/storage/applications
/home/CPANEL_USER/web-cms/backend/public/storage/settings
```

5. Upload frontend to:

```text
/home/CPANEL_USER/public_html/test.pn-tanahgrogot.go.id
```

6. Create Node.js app:

```text
Application root: public_html/test.pn-tanahgrogot.go.id
Startup file: server.js
Application mode: Production
Node version: 22+
```

7. Create backend `.env` and frontend Node env vars.
8. Install cPanel cron entries.
9. Run migrations/caches via browser bootstrap (`migrate.php`).
10. Restart Node app from cPanel UI.
11. Run smoke checks.

## Backend `.env` essentials

```env
APP_ENV=production
APP_DEBUG=false
APP_URL=https://api.pn-tanahgrogot.go.id
FRONTEND_URL=https://pn-tanahgrogot.go.id

DB_CONNECTION=mysql
DB_HOST=localhost
DB_DATABASE=CPANELUSER_web_cms
DB_USERNAME=CPANELUSER_web_cms
DB_PASSWORD=STRONG_PASSWORD

SESSION_DRIVER=file
SESSION_ENCRYPT=true
SESSION_DOMAIN=
SESSION_SECURE_COOKIE=true
SANCTUM_STATEFUL_DOMAINS=admin.pn-tanahgrogot.go.id,admin-api.pn-tanahgrogot.go.id

CACHE_STORE=database
QUEUE_CONNECTION=database
FILESYSTEM_DISK=public

API_SHARED_SECRET=GENERATE_64_CHAR_RANDOM_SECRET
CMS_FRONTEND_URL=https://admin.pn-tanahgrogot.go.id
CMS_API_URL=https://admin-api.pn-tanahgrogot.go.id
```

### Storage without symlinks

Since this hosting has no SSH and symlinks are blocked, the `public` disk writes directly
to a real directory inside the backend document root. Add these to backend `.env`:

```env
PUBLIC_DISK_ROOT=/home/CPANEL_USER/web-cms/backend/public/storage
PUBLIC_DISK_URL=https://api.pn-tanahgrogot.go.id/storage
```

Create the directory via cPanel File Manager:

```text
/home/CPANEL_USER/web-cms/backend/public/storage/
```

Do NOT run `php artisan storage:link`. It is not needed with this approach.

Generate secret:

```bash
openssl rand -hex 32
```

Use same value in frontend `BACKEND_API_SHARED_SECRET`.

## Backend deploy sequence

```bash
cd /home/CPANEL_USER/web-cms/backend
composer install --no-dev --prefer-dist --optimize-autoloader
composer audit --no-interaction
php artisan down
php artisan migrate --force
php artisan config:clear
php artisan route:clear
php artisan view:clear
php artisan event:clear
php artisan config:cache
php artisan route:cache
php artisan view:cache
php artisan event:cache
php artisan optimize
php artisan queue:restart
php artisan up
chmod -R 775 storage bootstrap/cache
chmod 600 .env
```

If Composer is unavailable on hosting, run Composer locally with production flags and upload `vendor/`.

## Personnel profiles schema change (operator-gated)

The personnel profiles feature adds `personnel_profiles` through
`backend/database/migrations/2026_10_21_000001_create_personnel_profiles_table.php`.
It does not migrate or overwrite existing profile pages or menu content. This
implementation task does not authorize a production migration or deployment;
apply the schema only in a separately approved release.

Before an approved migration:

- Back up the database and the configured public storage root, including
  `personnel-profiles/`, using the procedures in `BACKUP-RESTORE.md`.
- Rehearse on a production-like MySQL/MariaDB version. Confirm its support for
  a unique index on the generated `active_role_model` column and verify that
  multiple active change agents remain allowed while a second active Role
  Model is rejected.
- Deploy through the normal maintenance-mode backend sequence above; do not
  run this migration as an isolated production action.

After migration, inspect `SHOW CREATE TABLE personnel_profiles` and
`SHOW INDEX FROM personnel_profiles`. Confirm the generated column and unique
index `personnel_profiles_active_role_model_unique` exist before restoring
traffic. The migration creates the table and indexes through separate schema
statements; if it fails partway, stop and inspect the table, indexes, and
`migrations` ledger. Do not rerun blindly or assume the invariant exists.

Rollback notes:

- An application-only rollback may leave the additive table and its data in
  place; older application code ignores it. Do not roll back the schema as an
  automatic consequence of restoring application files.
- The migration `down()` drops the entire table and all personnel profile
  records. It does not delete photos from the public storage root. A schema
  rollback therefore requires separate operator approval and verified exports
  of both records and owned photos; use the approved database/file restore plan
  if those records must be recovered.

Note: `storage:link` is NOT used. Media is served from a real directory at `backend/public/storage/` configured via `PUBLIC_DISK_ROOT` env var.

**Purifier config rule:** any change to `backend/config/purifier.php` requires
`php artisan config:clear` followed by `php artisan config:cache` on the host (a manual
zip upload must run the same steps as `ops/scripts/cpanel-deploy.sh`), or the
old allowlist keeps applying from the config cache and saved content can be
silently degraded. Details: `ops/CPANEL_DEPLOYMENT.md` section 9,
"Purifier config changes".

## Frontend deploy sequence

Preferred on low-memory shared hosting: build locally, upload prebuilt standalone output.

Local build (npm; `package-lock.json` is the committed lockfile):

First export the selected public/CMS build origins and signed-read base from
[the release build procedure](CPANEL_DEPLOYMENT.md#build-time-browser-configuration),
plus the two distinct HMAC credentials through a private environment mechanism.
Keep selected non-secret targets exported for packaging and receipt verification.

```bash
cd /Users/macbook/Developer/php/web-cms/frontend
rm -rf .next
npm ci
npm run build:release
cp -R public .next/standalone/public
mkdir -p .next/standalone/.next
cp -R .next/static .next/standalone/.next/static
```

Upload to `/home/CPANEL_USER/public_html/test.pn-tanahgrogot.go.id`:

```text
.next/standalone/
.next/static/
public/
package.json
package-lock.json # required by npm ci on the server
```

Then restart Node.js App from cPanel UI.

**Package manager**: npm only (the committed lockfile is `frontend/package-lock.json`; Bun is no longer used by CI or the release pipeline).

**If building on cPanel** (check availability first — most cPanel hosts have Node but not `bun`):

```bash
cd /home/CPANEL_USER/public_html/test.pn-tanahgrogot.go.id
npm ci
rm -rf .next
npm run build
cp -R public .next/standalone/public
mkdir -p .next/standalone/.next
cp -R .next/static .next/standalone/.next/static
```

Node app env vars:

```env
NODE_ENV=production
HOSTNAME=127.0.0.1
PORT=3000
FRONTEND_URL=https://pn-tanahgrogot.go.id
NEXT_PUBLIC_BACKEND_API_BASE_URL=https://admin-api.pn-tanahgrogot.go.id/api/v1
CMS_FRONTEND_URL=https://admin.pn-tanahgrogot.go.id
NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL=https://api.pn-tanahgrogot.go.id
BACKEND_API_BASE_URL=https://api.pn-tanahgrogot.go.id/api/v1/public
BACKEND_API_SHARED_SECRET=SAME_64_CHAR_SECRET_AS_BACKEND
```

If cPanel injects its own `PORT`, use the cPanel-provided value.

## cPanel cron

Laravel scheduler, cPanel -> Cron Jobs. The trailing `curl` is a liveness
heartbeat: each cron pings its own URL on every successful run, and the ping
service (healthchecks.io or any cron-ping provider) alerts when pings stop.
The heartbeat MUST live on the cron command line — a ping scheduled inside
`schedule:run` shares the scheduler's failure domain and detects nothing.

```cron
* * * * * cd /home/CPANEL_USER/web-cms/backend && /usr/local/bin/php artisan schedule:run >> /home/CPANEL_USER/logs/web-cms-scheduler.log 2>&1 && curl -fsS -m 10 https://hc-ping.example.com/SCHEDULER-UUID >/dev/null
```

If no persistent queue worker/Supervisor is available, use cron fallback.
The app dispatches to three queues (`default`, `updates`, `imports`), so all
three must be listed or updater/import jobs sit in the `jobs` table forever:

```cron
* * * * * cd /home/CPANEL_USER/web-cms/backend && /usr/local/bin/php artisan queue:work --queue=default,updates,imports --stop-when-empty --tries=3 --timeout=900 >> /home/CPANEL_USER/logs/web-cms-queue.log 2>&1 && curl -fsS -m 10 https://hc-ping.example.com/QUEUE-UUID >/dev/null
```

Additional failure signals beyond the two cron heartbeats (set in `.env`,
each optional and public HTTPS only):

- `QUEUE_FAIL_HEARTBEAT_URL` — pinged when a queue job fails permanently,
  so stuck or repeated job failures alert even while the worker stays alive.
- `BACKUP_HEARTBEAT_URL` — pinged on `database:backup` success and
  `{url}/fail` on backup failure.
- `INTEGRATION_SYNC_HEARTBEAT_URL` — pinged when `integrations:sync-rss`,
  `integrations:sync-youtube`, or `integrations:sync-sipp` completes;
  `{url}/fail` when the command crashes or the SIPP window fully fails.
  A sync disabled by settings does not ping — remove its check from the
  ping service when disabling. Per-date SIPP failures (partial window) and
  RSS/YouTube item-level degradation log warnings instead of paging.
- An external uptime monitor on `https://api.<domain>/api/v1/health` covers
  "the whole site is down", which cron heartbeats cannot see.

Set `DB_QUEUE_RETRY_AFTER=1200` in `.env` — it must be strictly greater than
`--timeout` to prevent premature re-release of a still-running job.

Check PHP path on server:

```bash
which php
```

Check schedules:

```bash
cd /home/CPANEL_USER/web-cms/backend
php artisan schedule:list
```

## In-app update system

Release packages are built by `.github/workflows/release.yml` and installed from:

```text
/cms/dashboard/system-updates
```

Required GitHub Release assets:

```text
web-cms-{version}.tar.gz
web-cms-{version}.sha256
manifest.json
```

Production updater env:

```env
# APP_VERSION — leave unset; the updater reads the VERSION file shipped in
# the release package (single source of truth).
UPDATER_ENABLED=true
UPDATER_DRIVER=cpanel
UPDATER_GITHUB_REPO=kwanter/web-cms
UPDATER_GITHUB_TOKEN=
UPDATER_BASE_PATH=/home/CPANEL_USER/web-cms
UPDATER_BACKEND_PATH=/home/CPANEL_USER/web-cms/backend
UPDATER_FRONTEND_PATH=/home/CPANEL_USER/public_html/test.pn-tanahgrogot.go.id
UPDATER_STAGING_PATH=/home/CPANEL_USER/web-cms/backend/storage/app/updates/staging
UPDATER_BACKUP_PATH=/home/CPANEL_USER/web-cms/backend/storage/app/updates/backups
UPDATER_BACKUP_COMMAND="php artisan database:backup"
UPDATER_NODE_RESTART_COMMAND=
UPDATER_SMOKE_BASE_URL=https://pn-tanahgrogot.go.id
UPDATER_SMOKE_PATHS=/api/v1/health,/admin/login
UPDATER_V2_VERIFY_HOMEPAGE_CONTENT_MARKER="Pengadilan Negeri Tanah Grogot"
UPDATER_V2_VERIFY_STATIC_ASSET_PATH=/assets/pn-tanah-grogot-logo.png
UPDATER_V2_NONCE_CACHE_STORE=database
```

If `UPDATER_NODE_RESTART_COMMAND` is empty, updater installs files but admin must restart Node.js App manually from cPanel after frontend updates.

Updater copy rules preserve backend `.env`, `storage/`, and `public/storage`.

No SSH deployment workflow is required. If the in-app updater cannot be used, download the GitHub Release archive, verify the `.sha256` locally, extract it, then upload the backend/frontend folders manually with cPanel File Manager. Keep `.env`, `storage/`, and `public/storage` intact; restart the Node.js App in cPanel UI after frontend upload. Use cPanel Terminal for Artisan commands only if the host provides it; otherwise prefer the in-app updater because File Manager-only upload cannot run migrations safely.

## Post-deploy smoke checks

Backend:

```bash
curl -I https://api.pn-tanahgrogot.go.id
curl https://api.pn-tanahgrogot.go.id/api/v1/health
curl -I https://admin-api.pn-tanahgrogot.go.id/admin/login
```

Frontend:

```bash
curl -I https://pn-tanahgrogot.go.id
curl -I https://pn-tanahgrogot.go.id/berita
curl -I https://pn-tanahgrogot.go.id/jadwal-sidang
```

Manual checks:

- Homepage loads dynamic CMS sections.
- Public menu loads.
- Berita/detail page loads.
- Gallery images load from Laravel `/storage`.
- `/admin/login` opens on backend domain.
- Login works.
- Create/edit post works.
- Preview link opens frontend.
- Jadwal sidang loads.
- Cron-driven integrations run.

### CMS session authentication

Run this after any deploy that touches session handling, CORS, or CSRF bootstrap:

1. Confirm the backend Laravel `.env` configures `SESSION_COOKIE=web-cms-admin-session`, empty `SESSION_DOMAIN=` (host-only), `CMS_API_URL=https://admin-api.pn-tanahgrogot.go.id`, and `SANCTUM_STATEFUL_DOMAINS=admin.pn-tanahgrogot.go.id,admin-api.pn-tanahgrogot.go.id`.
2. Log in on `https://admin.pn-tanahgrogot.go.id/cms/login` and confirm:
   - `GET /api/v1/auth/csrf-token` returns JSON `{ "csrf_token": ... }` with `Cache-Control: private, no-store` and sets host-only cookies on `admin-api.pn-tanahgrogot.go.id` (no `Domain=` attribute).
   - `POST /api/v1/auth/login` carries `X-CSRF-TOKEN` and issues a host-only `web-cms-admin-session` cookie for `admin-api.pn-tanahgrogot.go.id`, never for `admin.` or the public host family.
3. Through the CMS browser client, confirm `GET /api/v1/auth/user` on
   `https://admin-api.pn-tanahgrogot.go.id` carries the CMS Origin and returns
   `200` with the logged-in user. A public-origin or missing-Origin browser
   request must not authenticate.
4. Confirm `GET /cms/dashboard` on the CMS frontend serves the private no-store shell (`200`), and in an authenticated browser stays on the dashboard rather than bouncing back to `/cms/login`.
5. Clear site cookies/session for `admin-api.pn-tanahgrogot.go.id` and confirm
   visiting `/cms/dashboard` redirects client-side to `/cms/login` after `GET /api/v1/auth/user` answers `401`.

If `GET /api/v1/auth/user` returns `401`, treat it as a separate Sanctum or session-configuration blocker — not part of the proxy cookie gate.

## Rollback

Before deploy:

- Export DB backup from cPanel/phpMyAdmin or `php artisan database:backup`.
- Keep timestamped copies of current backend/frontend folders.

Manual rollback:

```bash
# Backend
cd /home/CPANEL_USER/web-cms
mv backend backend_failed_YYYYMMDD_HHMM
mv backend_YYYYMMDD_HHMM_backup backend

cd backend
php artisan config:clear
php artisan route:clear
php artisan view:clear
php artisan event:clear
php artisan config:cache
php artisan route:cache
php artisan queue:restart
```

For frontend, rename folders in cPanel File Manager:

```text
public_html/test.pn-tanahgrogot.go.id -> test.pn-tanahgrogot.go.id_failed_YYYYMMDD_HHMM
test.pn-tanahgrogot.go.id_YYYYMMDD_HHMM_backup -> test.pn-tanahgrogot.go.id
```

Restart Node.js App from cPanel UI.

Prefer updater rollback from `/cms/dashboard/system-updates` when the update system is available.

## cPanel preflight

Before packaging a release (or after a fresh cPanel install), run:

```bash
bash ops/scripts/cpanel-preflight.sh [path/to/backend/.env]
```

This validates the configs and conditions that actually matter for cPanel shared hosting:

- `PUBLIC_DISK_ROOT` is set (no `storage:link` on cPanel)
- `SESSION_DRIVER=file` matches the operator-confirmed store; app cache permits
  `file` or `database`, queue requires `database`, and nonce rate limits require
  `UPDATER_V2_NONCE_CACHE_STORE=database` independently
- `CMS_API_URL` identifies the nested CMS API, `APP_URL` remains public, and
  updater smoke base, homepage marker, and logo identify the public Next process
- `APP_DEBUG=false`, `APP_ENV=production`, `APP_KEY` is set
- `DB_CONNECTION=mysql`
- `API_SHARED_SECRET` is set and reasonably long (≥ 32 chars)
- `SESSION_SECURE_COOKIE=true`, `UPDATER_ENABLED=true`, `LOG_CHANNEL=daily`
- `config/app.php` timezone is `Asia/Makassar` (court is in East Kalimantan / WITA)
- `ReleaseInstaller` does NOT call `storage:link` (the no-symlink design)

The preflight returns exit code 0 on success, 1 on critical failure, 0 with warnings on soft issues.

### Legacy VPS scripts (not for cPanel)

`ops/scripts/config-audit.sh`, `env-validator.sh`, and `mysql-health-check.sh` validate Apache/systemd/supervisor configs — none of which exist on cPanel shared hosting. They are retained for VPS deployments only. **Do not use them as the cPanel gate — use `cpanel-preflight.sh` instead.**

## VPS alternative

Older VPS deployment assets still exist under `ops/apache`, `ops/systemd`, `ops/supervisor`, and `ops/scripts`. Use them only for non-cPanel VPS deployments. They assume Apache reverse proxy, systemd, Supervisor, `/var/www/...` paths, and Linux service control. Do not apply those defaults to cPanel shared hosting.
