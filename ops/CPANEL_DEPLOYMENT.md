# cPanel Deployment Guide — Web CMS

Target: shared hosting / cPanel deployment for PN Tanah Grogot Web CMS.

Repo layout:

```text
web-cms/
├── backend/   Laravel 12 API + Filament admin
└── frontend/  Next.js 16 standalone public site + CMS dashboard
```

Important: this app is NOT a simple static PHP-only site.

- Laravel backend can run on normal cPanel PHP hosting.
- Next.js frontend needs Node.js app support on cPanel.
- If cPanel has no Node.js Application feature, deploy only Laravel admin/API there, or use separate hosting for frontend (VPS/Vercel/Node-capable cPanel).
- Current `frontend/next.config.ts` uses `output: "standalone"`; it is designed for a Node runtime, not static export.

---

## 1. Required hosting features

Ask hosting provider / check cPanel for:

- PHP 8.3 preferred, PHP 8.2 minimum
- Composer available, or allow uploading `vendor/`
- MySQL database
- No SSH required — all deploy via in-app updater or cPanel File Manager
- Cron Jobs feature
- Node.js Application / Setup Node.js App feature
- Node.js 22+ recommended
- Ability to set document root to Laravel `backend/public`
- Ability to set environment variables for Node app

Required PHP extensions usually needed by Laravel/Filament:

```text
bcmath
ctype
curl
dom
fileinfo
filter
hash
intl
json
mbstring
openssl
pdo
pdo_mysql
session
tokenizer
xml
zip
```

---

## 2. Recommended domain layout

```text
https://test.pn-tanahgrogot.go.id/   -> Next.js frontend Node app (public_html/test.pn-tanahgrogot.go.id)
https://api.pn-tanahgrogot.go.id/    -> Laravel backend public dir
https://api.pn-tanahgrogot.go.id/admin -> Filament admin
```

Frontend lives in `public_html/test.pn-tanahgrogot.go.id` as a cPanel subdomain document root
running as a Node.js Application (Setup Node.js App). The Node app root is the document root
of the subdomain.
Backend API uses a separate subdomain pointing to `backend/public`.

No SSH and no symlinks available on this hosting. Media uploads use a real directory
via `PUBLIC_DISK_ROOT` env var.

---

## 3. Local build before upload

From local machine:

```bash
cd /Users/macbook/Developer/php/web-cms

# Backend verify
cd backend
composer install
php artisan test
./vendor/bin/pint --test
php artisan route:cache
php artisan config:cache
php artisan view:cache
php artisan event:cache
php artisan optimize:clear
cd ..

# Frontend build
cd frontend
rm -rf .next
# Use bun if available, npm as cPanel fallback
bun install   || npm install --legacy-peer-deps
bun run build || npm run build
cd ..
```

If build passes, package files.

---

## 4. Backend upload package

Upload `backend/` to cPanel, for example:

```text
/home/CPANEL_USER/web-cms/backend
```

Do NOT put the whole Laravel app inside `public_html` if possible.
Only Laravel `public/` should be web-accessible.

Recommended cPanel document root for backend subdomain:

```text
api.pn-tanahgrogot.go.id -> /home/CPANEL_USER/web-cms/backend/public
```

If cPanel forces files under `public_html`, use:

```text
/home/CPANEL_USER/web-cms/backend          # app files outside web root
/home/CPANEL_USER/public_html/api          # symlink or copied public dir if supported
```

Preferred: configure subdomain document root directly to `backend/public`.

---

## 5. Backend install via cPanel File Manager

```bash
cd /home/CPANEL_USER/web-cms/backend

composer install --no-dev --prefer-dist --optimize-autoloader
cp .env.example .env
php artisan key:generate
```

If Composer is not available on hosting:

```bash
# local machine
cd backend
composer install --no-dev --prefer-dist --optimize-autoloader

# upload backend including vendor/
```

---

## 6. Backend .env for cPanel

Edit:

```text
/home/CPANEL_USER/web-cms/backend/.env
```

Example:

```env
APP_NAME="PN Tanah Grogot CMS"
APP_ENV=production
APP_KEY=base64:GENERATED_KEY
APP_DEBUG=false
APP_URL=https://api.pn-tanahgrogot.go.id
FRONTEND_URL=https://test.pn-tanahgrogot.go.id

APP_LOCALE=id
APP_FALLBACK_LOCALE=id
APP_FAKER_LOCALE=id_ID

LOG_CHANNEL=daily
LOG_DAILY_DAYS=14
LOG_LEVEL=warning

DB_CONNECTION=mysql
DB_HOST=localhost
DB_PORT=3306
DB_DATABASE=CPANELUSER_web_cms
DB_USERNAME=CPANELUSER_web_cms
DB_PASSWORD=STRONG_PASSWORD

SESSION_DRIVER=database
SESSION_LIFETIME=120
SESSION_ENCRYPT=true
SESSION_PATH=/
SESSION_DOMAIN=.pn-tanahgrogot.go.id
SESSION_SECURE_COOKIE=true

SANCTUM_STATEFUL_DOMAINS=test.pn-tanahgrogot.go.id,api.pn-tanahgrogot.go.id

CACHE_STORE=database
QUEUE_CONNECTION=database
FILESYSTEM_DISK=public

MAIL_MAILER=smtp
MAIL_HOST=mail.pn-tanahgrogot.go.id
MAIL_PORT=587
MAIL_USERNAME=no-reply@pn-tanahgrogot.go.id
MAIL_PASSWORD=MAIL_PASSWORD
MAIL_ENCRYPTION=tls
MAIL_FROM_ADDRESS=no-reply@pn-tanahgrogot.go.id
MAIL_FROM_NAME="PN Tanah Grogot CMS"

API_SHARED_SECRET=GENERATE_64_CHAR_RANDOM_SECRET
MYSQLDUMP_BINARY=/usr/bin/mysqldump
BACKUP_RETENTION_DAYS=7
```

Generate API secret locally:

```bash
openssl rand -hex 32
```

Use same value in frontend `BACKEND_API_SHARED_SECRET`.

---

## 7. Backend database setup

Create MySQL DB + user in cPanel:

1. cPanel → MySQL Databases
2. Create database: `web_cms`
3. Create user + strong password
4. Add user to DB with ALL PRIVILEGES
5. Put cPanel-prefixed DB name/user into `.env`

Then run **first-install setup** (migrate + seed once). Two paths depending
on hosting access:

### 7a. Host WITH Terminal / SSH

```bash
cd /home/CPANEL_USER/web-cms/backend
php artisan migrate --force
php artisan db:seed --force
```

### 7b. Host WITHOUT Terminal / SSH (no-Terminal cPanel)

Use the browser bootstrap runner `ops/bootstrap/migrate.php`. It runs
`key:generate`, `migrate`, `db:seed`, and the cache commands in one shot —
no Terminal needed, all driven from cPanel File Manager + a browser:

1. Locally, edit `ops/bootstrap/migrate.php` and set `$expectedToken` to a
   random value (`openssl rand -hex 24`).
2. Upload it via cPanel File Manager:
   - split-domain layout → `backend/public/migrate.php`
   - public_html-all-in layout → `public_html/migrate.php`
3. Open once in a browser:
   `https://YOUR_DOMAIN/migrate.php?token=YOUR_TOKEN`
4. After SUCCESS, **delete `migrate.php`** via File Manager. The script
   also self-deletes and refuses to run twice (lock file in
   `storage/app/updates/.bootstrap-ran`).

Full steps for the all-in layout are in [§13b](#13b-public_html-all-in-layout-no-ssh-no-subdomain-docroots).

---

Both paths are for the **first install only**. The `db:seed` step
creates bootstrap data (default admin, roles, settings) and is NOT idempotent
— re-running it can duplicate rows or reset configured values. Do not re-run
`db:seed` on routine deploys.

For routine deploys via `ops/scripts/cpanel-deploy.sh`, seeding is **off by
default**. The deploy script runs `migrate --force` every time (safe) but
gates `db:seed --force` behind an explicit opt-in:

```bash
# Routine deploy — no seeding:
bash ops/scripts/cpanel-deploy.sh

# First install, or an intentional reseed:
RUN_SEED_ON_DEPLOY=true bash ops/scripts/cpanel-deploy.sh
```

If you prefer to seed outside the deploy script on a fresh install, run
`php artisan db:seed --force` manually once after the first deploy instead.

---

## 8. Backend optimize + storage

```bash
cd /home/CPANEL_USER/web-cms/backend

php artisan optimize:clear
php artisan config:cache
php artisan route:cache
php artisan view:cache
php artisan event:cache
php artisan optimize
```

**No `storage:link` needed.** This hosting has no SSH and symlinks are blocked.
Instead, the `public` disk writes directly to a real directory inside the backend
document root via `PUBLIC_DISK_ROOT` env var.

Add to backend `.env`:

```env
PUBLIC_DISK_ROOT=/home/CPANEL_USER/web-cms/backend/public/storage
PUBLIC_DISK_URL=https://api.pn-tanahgrogot.go.id/storage
```

Create the real directory via cPanel File Manager:

```text
/home/CPANEL_USER/web-cms/backend/public/storage/
/home/CPANEL_USER/web-cms/backend/public/storage/posts/
/home/CPANEL_USER/web-cms/backend/public/storage/pages/
/home/CPANEL_USER/web-cms/backend/public/storage/gallery/
/home/CPANEL_USER/web-cms/backend/public/storage/applications/
/home/CPANEL_USER/web-cms/backend/public/storage/settings/
```

Do NOT run `php artisan storage:link`.

Permissions:

```bash
chmod -R 775 storage bootstrap/cache
chmod 600 .env
```

On cPanel, do NOT use `www-data`; the owner should be the cPanel account user.

---

## 9. Frontend cPanel Node app setup

Upload frontend to:

```text
/home/CPANEL_USER/public_html/test.pn-tanahgrogot.go.id
```

In cPanel:

1. Open `Setup Node.js App`
2. Create Application
3. Node.js version: 22+ if available
4. Application mode: Production
5. Application root:

```text
public_html/test.pn-tanahgrogot.go.id
```

6. Application URL:

```text
test.pn-tanahgrogot.go.id
```

7. Application startup file:

```text
server.js
```

8. Add env vars:

```env
NODE_ENV=production
HOSTNAME=127.0.0.1
PORT=3000
FRONTEND_URL=https://test.pn-tanahgrogot.go.id
BACKEND_API_BASE_URL=https://api.pn-tanahgrogot.go.id/api/v1/public
BACKEND_API_SHARED_SECRET=SAME_64_CHAR_SECRET_AS_BACKEND
```

If cPanel assigns its own port, use the cPanel-provided `PORT` value. Do not hardcode `3000` if Setup Node.js App injects `PORT`.

---

## 10. Frontend build (local, then upload via cPanel File Manager)

No SSH required. Build the frontend on your local machine, then upload the output:

```bash
# local machine
cd /Users/macbook/Developer/php/web-cms/frontend
bun install --frozen-lockfile || npm install --legacy-peer-deps
rm -rf .next
bun run build || npm run build
```

Ensure these files/dirs exist after build:

```text
.next/standalone/server.js
.next/static/
public/
```

Copy static assets into standalone bundle if not already included:

```bash
cp -R public .next/standalone/public
mkdir -p .next/standalone/.next
cp -R .next/static .next/standalone/.next/static
```

Upload the entire `frontend/` folder (or only the generated standalone assets) to `/home/CPANEL_USER/public_html/test.pn-tanahgrogot.go.id` via cPanel File Manager. Do not overwrite existing Node app configuration.

The packaged upload flattens `.next/standalone/` into `/home/CPANEL_USER/public_html/test.pn-tanahgrogot.go.id`, so prefer uploading/extracting the package output instead of hand-copying raw `.next/standalone`.

Upload/extract these package output files/dirs:

```text
server.js
.next/
public/
package.json
bun.lock          # keep if built with bun; delete if built with npm
package-lock.json # generated if npm was used
```

Then in cPanel app root, make sure startup file still points to:

```text
server.js
```

---

## 11. Cron jobs

Laravel scheduler, cPanel → Cron Jobs:

```cron
* * * * * cd /home/CPANEL_USER/web-cms/backend && /usr/local/bin/php artisan schedule:run >> /home/CPANEL_USER/logs/web-cms-scheduler.log 2>&1
```

If PHP path differs:

```bash
which php
```

Current Laravel schedules are defined in `backend/bootstrap/app.php`:

```text
visitors:rollup                 hourly
posts:publish-scheduled          every minute
visitors:purge                   daily at 03:00
integrations:sync-rss            hourly
integrations:sync-sipp           every 30 minutes
integrations:sync-youtube        every 6 hours
database:backup                  daily at 01:30
posts:cleanup-temp               every 5 minutes
```

Check on server:

```bash
cd /home/CPANEL_USER/web-cms/backend
php artisan schedule:list
```

Manual sync commands:

```bash
php artisan integrations:sync-rss
php artisan integrations:sync-sipp
php artisan integrations:sync-youtube
```

Integration config lives in DB `settings` table and is editable through admin settings API/UI:

```text
rss_sources          map: source label -> RSS URL
sipp_schedule_url    default: https://sipp.pn-tanahgrogot.go.id/list_jadwal_sidang
youtube_feed_url     YouTube Atom feed URL
integration_toggles  rss/youtube/sipp booleans
```

Defaults are seeded in `backend/database/seeders/DatabaseSeeder.php`.

Queue worker on shared cPanel is tricky.

Preferred if cPanel supports persistent processes / Supervisor: run:

```bash
cd /home/CPANEL_USER/web-cms/backend
php artisan queue:work --tries=3 --timeout=90
```

If no persistent worker support, use cron fallback every minute:

```cron
* * * * * cd /home/CPANEL_USER/web-cms/backend && /usr/local/bin/php artisan queue:work --stop-when-empty --tries=3 --timeout=90 >> /home/CPANEL_USER/logs/web-cms-queue.log 2>&1
```

---

## 12. Deployment update sequence

Preferred production path: use GitHub Release packages + in-app updater at `/cms/dashboard/system-updates`.

Required release assets:

```text
web-cms-{version}.tar.gz
web-cms-{version}.sha256
manifest.json
```

Required backend `.env` for updater:

```env
APP_VERSION=1.2.3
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
UPDATER_SMOKE_BASE_URL=https://api.pn-tanahgrogot.go.id
UPDATER_SMOKE_PATHS=/api/v1/health,/admin/login
```

Updater flow:

1. Download GitHub Release package + checksum.
2. Verify SHA256.
3. Extract to staging.
4. Backup configured backend/frontend paths.
5. Copy files into cPanel app paths.
6. Preserve backend `.env`, `storage/`, and `public/storage`.
7. Run Artisan deploy commands.
8. If `UPDATER_NODE_RESTART_COMMAND` is empty, restart Node.js App manually from cPanel UI.

Manual update fallback when the in-app updater cannot be used and SSH is unavailable:

1. Download `web-cms-{version}.tar.gz` and `web-cms-{version}.sha256` from GitHub Releases.
2. Verify checksum locally:

```bash
shasum -a 256 -c web-cms-{version}.sha256
```

3. Extract the archive locally.
4. Open cPanel File Manager.
5. Backup current folders by compressing/downloading:
   - `/home/CPANEL_USER/web-cms/backend`
   - `/home/CPANEL_USER/public_html/test.pn-tanahgrogot.go.id`
6. Upload extracted `backend/` files to `/home/CPANEL_USER/web-cms/backend`.
   - Do not overwrite `.env`.
   - Do not delete `storage/`.
   - Do not delete `public/storage`.
   - If Composer is unavailable on cPanel, include prebuilt `vendor/` from local `composer install --no-dev --prefer-dist --optimize-autoloader`.
7. Upload extracted frontend standalone files to `/home/CPANEL_USER/public_html/test.pn-tanahgrogot.go.id`.
8. In cPanel Terminal, if available, run the Artisan deploy commands from section 11. If Terminal is unavailable, use the in-app updater for DB migrations/caches; pure File Manager upload cannot safely run migrations.
9. Restart the Node.js App from cPanel UI.

If cPanel memory is low, build frontend locally, upload `.next/standalone`, `.next/static`, `public`, `package.json`, and `bun.lock` or `package-lock.json`, then restart Node app.

---

## 13. Smoke tests after deploy

Backend:

```bash
curl -I https://api.pn-tanahgrogot.go.id
curl https://api.pn-tanahgrogot.go.id/api/v1/health
curl -I https://api.pn-tanahgrogot.go.id/admin/login
```

Frontend:

```bash
curl -I https://test.pn-tanahgrogot.go.id
curl -I https://test.pn-tanahgrogot.go.id/berita
curl -I https://test.pn-tanahgrogot.go.id/jadwal-sidang
```

Manual checks:

- Homepage loads
- Public menu loads
- Berita/detail page loads
- Gallery images load from Laravel `/storage`
- `/admin/login` opens on backend domain
- Login works
- Create/edit post works
- Preview link opens frontend
- Jadwal sidang loads
- Cron-driven integrations run

## 13b. public_html-all-in layout (no SSH, no subdomain docroots)

Some cPanel hosts force all files under `public_html/` and offer neither SSH
nor custom subdomain document roots. The split-domain layout (above) is
impossible there. Use this alternative layout instead.

### Layout

```text
/home/CPANEL_USER/public_html/
├── .htaccess                # Blocks /src/, rewrites to index.php
├── index.php                # Front controller → src/vendor/autoload.php
├── favicon.ico, robots.txt  # Laravel public assets (copied from backend/public/)
├── storage/                 # PUBLIC_DISK_ROOT (web-accessible, real dir, no symlink)
│   ├── posts/
│   ├── pages/
│   ├── gallery/
│   ├── applications/
│   └── settings/
├── frontend/                # Next.js standalone Node.js App
│   ├── server.js
│   ├── .next/
│   └── public/
└── src/                     # Laravel application (PROTECTED by .htaccess)
    ├── .htaccess            # Require all denied (defense-in-depth)
    ├── app/
    ├── bootstrap/
    ├── config/
    ├── database/
    ├── resources/
    ├── routes/
    ├── storage/             # Laravel runtime storage (logs, cache, sessions)
    ├── vendor/
    ├── artisan
    ├── composer.json
    ├── composer.lock
    └── .env
```

### Build the package

Build with the `--layout public-html` flag instead of the default
split-domain packaging:

```bash
bash ops/scripts/cpanel-package.sh 0.0.1-test --layout public-html
```

This produces a tarball/zip containing an `index.php` and `.htaccess` at the
root and an `.htaccess` inside `src/`.

### First deploy steps

1. Upload `web-cms-{version}.tar.gz` via cPanel File Manager.
2. Extract directly into `/home/CPANEL_USER/public_html/`. The package ships
   the layout files at the right place — no manual file shuffling required.
3. Create subdirs under `public_html/storage/`:
   `posts/`, `pages/`, `gallery/`, `applications/`, `settings/`.
4. Add `public_html/storage/.htaccess` containing `Require all denied`
   (defense-in-depth on the media directory).
5. Copy `ops/cpanel.env.template` to `public_html/src/.env`. Fill in:
   - `APP_KEY` (generate locally with `php artisan key:generate --show`)
   - `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`
   - `API_SHARED_SECRET` (≥32 chars)
   - `PUBLIC_DISK_ROOT=/home/CPANEL_USER/public_html/storage`
   - `UPDATER_BACKEND_PATH=/home/CPANEL_USER/public_html/src`
   - `UPDATER_FRONTEND_PATH=/home/CPANEL_USER/public_html/frontend`
6. Run migrations via `migrate.php`:
   - Edit `ops/bootstrap/migrate.php` and set `$token` to a random string.
   - Upload it to `public_html/migrate.php`.
   - Open `https://YOURDOMAIN/migrate.php?token=YOUR_TOKEN` ONCE.
   - DELETE `migrate.php` from the server afterwards.
7. Setup Node.js App in cPanel:
   - Application root: `public_html/frontend`
   - Startup file: `server.js`
   - Application mode: Production
   - Node version: 22+
8. Add cPanel cron (every minute):
   ```text
   * * * * * cd /home/CPANEL_USER/public_html/src && php artisan schedule:run >> /dev/null 2>&1
   ```
9. Smoke test: `curl https://YOURDOMAIN/api/v1/health`

### Updates

The in-app updater at `/cms/dashboard/system-updates` works in this layout.
Path overrides are in `public_html/src/.env`. The updater copies into the
paths configured by `UPDATER_BACKEND_PATH` and `UPDATER_FRONTEND_PATH`, which
point at `public_html/src` and `public_html/frontend` respectively.

The `storage/` subdirectory at `public_html/storage/` is preserved across
updates (it's the public disk, configured as an exclusion).

The `src/storage/` directory is also preserved (it's Laravel's runtime
storage — logs, framework cache, sessions, app updates/backups staging).

After the updater finishes, restart the Node.js App from cPanel UI. There's
no SSH command available, so leave `UPDATER_NODE_RESTART_COMMAND` empty.

### Security

- Root `.htaccess` blocks `/src/`, `artisan`, `composer.json`, `composer.lock`.
- `src/.htaccess` adds `Require all denied` (defense-in-depth — even if root
  rules fail, source is still denied).
- `storage/.htaccess` blocks direct access to media controller internals if
  they ever leak (Filament private disk).
- `migrate.php` self-deletes after success and uses a token + lock file.

---

## 14. Common cPanel problems

### 500 error after upload

Run:

```bash
cd /home/CPANEL_USER/web-cms/backend
php artisan optimize:clear
php artisan config:cache
chmod -R 775 storage bootstrap/cache
```

Check:

```text
storage/logs/laravel.log
cPanel Errors page
```

### Laravel route cache fails

Run:

```bash
php artisan route:clear
php artisan route:list
```

Fix duplicate route names / closure routes if reported.

### Storage images 404

Since this hosting uses `PUBLIC_DISK_ROOT` (no symlink), check:

```bash
# Verify the real storage directory exists and is web-accessible
ls -la public/storage
```

Checklist:

- `PUBLIC_DISK_ROOT` in `.env` points at `backend/public/storage` (a real directory).
- `PUBLIC_DISK_URL` matches the public URL, e.g. `https://api.pn-tanahgrogot.go.id/storage`.
- The directory exists and was created via cPanel File Manager.
- Directory permissions allow web serving (755 dirs, 644 files).
- `php artisan config:clear && php artisan config:cache` after changing env.

Do NOT run `php artisan storage:link` — it is not used in this setup.

### Next.js app starts but assets 404

Ensure copied:

```bash
cp -R public .next/standalone/public
mkdir -p .next/standalone/.next
cp -R .next/static .next/standalone/.next/static
```

Restart Node app.

### Next.js cannot call API

Check frontend env:

```env
BACKEND_API_BASE_URL=https://api.pn-tanahgrogot.go.id/api/v1/public
BACKEND_API_SHARED_SECRET=same-as-backend
```

Check backend env:

```env
API_SHARED_SECRET=same-as-frontend
FRONTEND_URL=https://test.pn-tanahgrogot.go.id
SANCTUM_STATEFUL_DOMAINS=test.pn-tanahgrogot.go.id,api.pn-tanahgrogot.go.id
SESSION_DOMAIN=.pn-tanahgrogot.go.id
```

### Build fails with `ENOTEMPTY .next/server`

macOS/local cleanup:

```bash
cd frontend
rm -rf .next
bun run build || npm run build
```

Usually caused by hidden files like `.DS_Store` inside `.next`.

### Hosting has no Node.js app support

Options:

1. Host Laravel backend on cPanel, deploy frontend to Vercel or VPS.
2. Ask provider to enable Node.js Application support.
3. Convert frontend to static export only if all dynamic requirements are compatible. Current project is not configured for this.

---

## 15. Security checklist

- `APP_ENV=production`
- `APP_DEBUG=false`
- Strong `APP_KEY`
- Strong `API_SHARED_SECRET` 64 hex chars
- Strong DB password
- `.env` permission `600`
- HTTPS enabled on frontend + backend domains
- Force HTTPS in cPanel
- MySQL not remotely exposed
- Disable directory listing
- Keep `storage/`, `.env`, `vendor/`, source app files outside public web root
- Only `backend/public` is backend web root
- Remove `X-Powered-By` where hosting allows
- Add HSTS if domain is HTTPS-only

---

## 16. Minimal file upload checklist

Backend upload:

```text
backend/app
backend/bootstrap
backend/config
backend/database
backend/public
backend/resources
backend/routes
backend/storage
backend/vendor       # if composer not run on server
backend/artisan
backend/composer.json
backend/composer.lock
backend/.env         # create on server; do not commit
```

Do not upload:

```text
backend/tests
backend/node_modules
backend/.git
```

Frontend upload if building on server:

```text
frontend/src
frontend/public
frontend/package.json
frontend/bun.lock
frontend/next.config.ts
frontend/tsconfig.json
frontend/postcss.config.*
frontend/components.json
```

Frontend upload if prebuilt locally:

```text
frontend/.next/standalone
frontend/.next/static
frontend/public
frontend/package.json
frontend/bun.lock
```

Do not upload:

```text
frontend/node_modules
frontend/.git
```

---

## 17. Rollback

Before deploy:

- Export DB backup from cPanel phpMyAdmin or `mysqldump`.
- Keep previous `backend/` and `frontend/` folder as timestamped backup.

Example:

```bash
mv backend backend_YYYYMMDD_HHMM_backup
mv frontend frontend_YYYYMMDD_HHMM_backup
```

Rollback:

```bash
mv backend_failed backend_failed_YYYYMMDD_HHMM
mv backend_YYYYMMDD_HHMM_backup backend

mv frontend_failed frontend_failed_YYYYMMDD_HHMM
mv frontend_YYYYMMDD_HHMM_backup frontend

cd backend
php artisan optimize:clear
php artisan config:cache
php artisan route:cache
php artisan queue:restart
```

Restart Node app from cPanel UI.
