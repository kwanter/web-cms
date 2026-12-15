# cPanel Deployment Guide — Web CMS

Target: shared hosting / cPanel deployment for PN Tanah Grogot Web CMS.

For the split public/CMS topology, the [CMS origin isolation cutover](#cms-origin-isolation-cutover)
below supersedes older test-host examples. Rehearse it first with
[the hosting rehearsal checklist](HOSTING-REHEARSAL.md). No procedure here
authorizes a production action without the operator's separate approval.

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
- Composer available, or allow uploading prebuilt `vendor/`
- MySQL database
- No SSH required
- No cPanel Terminal required if using the File Manager + browser bootstrap path below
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
https://pn-tanahgrogot.go.id/   -> Next.js frontend Node app (public_html/test.pn-tanahgrogot.go.id)
https://admin.pn-tanahgrogot.go.id/ -> same Next.js root and process
https://api.pn-tanahgrogot.go.id/    -> Laravel backend public dir
https://api.admin.pn-tanahgrogot.go.id/ -> same Laravel public dir, CMS-only surface
https://api.admin.pn-tanahgrogot.go.id/admin -> Filament admin
```

Frontend lives in `public_html/test.pn-tanahgrogot.go.id` as a cPanel subdomain document root
running as a Node.js Application (Setup Node.js App). The Node app root is the document root
of the subdomain.
Backend API uses a separate subdomain pointing to `backend/public`.

No SSH and no symlinks available on this hosting. Media uploads use a real directory
via `PUBLIC_DISK_ROOT` env var.

---

## 3. No-terminal first install path

Use this path when the hosting account has cPanel UI access but **no SSH and no
cPanel Terminal**. The server operator should not run Composer, npm, Bun, or
Artisan commands on the hosting account.

This path requires a release archive that was already prepared by a developer or
CI. The archive must include:

```text
backend/                 Laravel app
backend/vendor/          Composer production dependencies
frontend/server.js       Next.js standalone server
frontend/.next/          Next.js standalone/static output
frontend/public/         Frontend public assets
ops/bootstrap/migrate.php
ops/cpanel.env.template
manifest.json
```

The frontend in that archive must be built with the production browser API base:

```env
NEXT_PUBLIC_BACKEND_API_BASE_URL=https://api.admin.pn-tanahgrogot.go.id/api/v1
FRONTEND_URL=https://pn-tanahgrogot.go.id
FRONTEND_PUBLIC_HOST_ALIASES=test.pn-tanahgrogot.go.id,new.pn-tanahgrogot.go.id,pn.tanahgrogot.go.id,web.pn-tanahgrogot.go.id
CMS_FRONTEND_URL=https://admin.pn-tanahgrogot.go.id
NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL=https://api.pn-tanahgrogot.go.id
BACKEND_API_BASE_URL=https://api.pn-tanahgrogot.go.id/api/v1/public
```

This is a build-time value for browser/admin code. Setting it only in cPanel
after the frontend is already built will not repair the client bundle; it can
fall back to localhost.

`FRONTEND_PUBLIC_HOST_ALIASES` is required, not optional, for as long as the
public site is served from an alias such as `new.pn-tanahgrogot.go.id`.
`next.config.ts` bakes the host-scoped security headers into the build, so an
alias that is missing from the build environment falls into the `default`
policy: no `frame-src https://www.google.com/maps` and no public media origin.
Everything else looks healthy, but the `/hubungi-kami` map embed is refused by
the browser (release 1.22.4 shipped exactly this way, from a build that omitted
the variable).


Prefer the `.zip` release package for cPanel File Manager extraction. A
`.tar.gz` package is also fine if the hosting File Manager can extract it.

### 3.1 Create database in cPanel

1. Open cPanel -> `MySQL Databases`.
2. Create database, for example `web_cms`.
3. Create a database user with a strong password.
4. Add the user to the database with `ALL PRIVILEGES`.
5. Note the cPanel-prefixed names, for example:

```text
DB_DATABASE=cpaneluser_web_cms
DB_USERNAME=cpaneluser_webcms
DB_PASSWORD=the_password_you_created
```

### 3.2 Upload backend and frontend with File Manager

1. Open cPanel -> `File Manager`.
2. Create this backend folder if it does not exist:

```text
/home/CPANEL_USER/web-cms/backend
```

3. Upload the release archive.
4. Extract it.
5. Move or copy the extracted `backend/` contents into:

```text
/home/CPANEL_USER/web-cms/backend
```

6. Move or copy the extracted `frontend/` contents into:

```text
/home/CPANEL_USER/public_html/test.pn-tanahgrogot.go.id
```

Do not place the whole Laravel backend inside `public_html`. The backend
subdomain document root should point to:

```text
/home/CPANEL_USER/web-cms/backend/public
```

### 3.3 Create backend `.env`

In File Manager, create:

```text
/home/CPANEL_USER/web-cms/backend/.env
```

Use `ops/cpanel.env.template` from the release archive as the starting point.
Replace at minimum:

```env
APP_URL=https://api.pn-tanahgrogot.go.id
FRONTEND_URL=https://pn-tanahgrogot.go.id
FRONTEND_APP_URL=https://pn-tanahgrogot.go.id

DB_HOST=localhost
DB_DATABASE=CPANEL_PREFIXED_DATABASE
DB_USERNAME=CPANEL_PREFIXED_USER
DB_PASSWORD=DATABASE_PASSWORD

API_SHARED_SECRET=GENERATE_64_CHAR_HEX_SECRET

PUBLIC_DISK_ROOT=/home/CPANEL_USER/web-cms/backend/public/storage
PUBLIC_DISK_URL=https://api.pn-tanahgrogot.go.id/storage

UPDATER_BASE_PATH=/home/CPANEL_USER/web-cms
UPDATER_BACKEND_PATH=/home/CPANEL_USER/web-cms/backend
UPDATER_FRONTEND_PATH=/home/CPANEL_USER/public_html/test.pn-tanahgrogot.go.id
UPDATER_STAGING_PATH=/home/CPANEL_USER/web-cms/backend/storage/app/updates/staging
UPDATER_BACKUP_PATH=/home/CPANEL_USER/web-cms/backend/storage/app/updates/backups
UPDATER_SMOKE_BASE_URL=https://pn-tanahgrogot.go.id
CMS_FRONTEND_URL=https://admin.pn-tanahgrogot.go.id
CMS_API_URL=https://api.admin.pn-tanahgrogot.go.id
UPDATER_V2_VERIFY_HOMEPAGE_CONTENT_MARKER="Pengadilan Negeri Tanah Grogot"
UPDATER_V2_VERIFY_STATIC_ASSET_PATH=/assets/pn-tanah-grogot-logo.png
UPDATER_V2_NONCE_CACHE_STORE=database
```

Leave `APP_KEY=` empty for first install. The browser bootstrap generates it.

Generate `API_SHARED_SECRET` on a trusted local machine or password manager as
64 random hex characters. Use the same value later in the Node.js app
environment as `BACKEND_API_SHARED_SECRET`.

Use the MySQL hostname shown by cPanel if the host provides one. Otherwise,
`localhost` is the safest default for cPanel MySQL.

### 3.4 Create storage folders without symlinks

In File Manager, create these real directories:

```text
/home/CPANEL_USER/web-cms/backend/public/storage
/home/CPANEL_USER/web-cms/backend/public/storage/posts
/home/CPANEL_USER/web-cms/backend/public/storage/pages
/home/CPANEL_USER/web-cms/backend/public/storage/gallery
/home/CPANEL_USER/web-cms/backend/public/storage/applications
/home/CPANEL_USER/web-cms/backend/public/storage/settings
```

Do not create a symlink and do not run `storage:link`.

Also make sure these folders exist and are writable by the cPanel account:

```text
/home/CPANEL_USER/web-cms/backend/storage
/home/CPANEL_USER/web-cms/backend/bootstrap/cache
```

Use File Manager `Permissions` if needed:

```text
directories: 755 or 775
files:       644
.env:        600 if the host allows it, otherwise 640 or 644
```

### 3.5 Point domains/subdomains

In cPanel `Domains` or `Subdomains`, configure:

```text
api.pn-tanahgrogot.go.id
Document root: /home/CPANEL_USER/web-cms/backend/public

pn-tanahgrogot.go.id
Document root: /home/CPANEL_USER/public_html/test.pn-tanahgrogot.go.id
```

Enable HTTPS/SSL for both domains before running the bootstrap.

### 3.6 Run first-install bootstrap from browser

The release archive includes:

```text
ops/bootstrap/migrate.php
```

Before uploading it into the public backend folder, edit this line:

```php
$expectedToken = 'CHANGE_ME_SET_RANDOM_TOKEN_BEFORE_UPLOAD';
```

Set it to a random one-time token, for example 48+ random hex characters. Do
not use a normal password.

Upload the edited file to:

```text
/home/CPANEL_USER/web-cms/backend/public/migrate.php
```

Open this URL exactly once, sending the token as a header (never a query
string — query tokens land in access logs and Referer):

```text
curl -H "X-Bootstrap-Token: YOUR_RANDOM_TOKEN" https://api.pn-tanahgrogot.go.id/migrate.php
```

The bootstrap runs:

```text
key:generate --force
down
migrate --force
config:cache
route:cache
view:cache
event:cache
up
```

It writes a one-shot lock file and attempts to delete itself after success.
After the browser shows `SUCCESS`, immediately check File Manager and delete the
file if it still exists:

```text
/home/CPANEL_USER/web-cms/backend/public/migrate.php
```

Never leave `migrate.php` publicly accessible. Do not use it for routine
updates. It deliberately does NOT run `db:seed` (seeding ships known
credentials) — see §3.7 for creating accounts after the bootstrap.

If bootstrap fails:

- Copy the visible error text.
- Delete `public/migrate.php` while fixing `.env`, database credentials, or
  permissions.
- Re-upload a freshly tokenized `migrate.php` only when ready to retry.
- If the lock file exists after a failed or partial run, remove it only after
  confirming the database can safely be retried:

```text
/home/CPANEL_USER/web-cms/backend/storage/app/updates/.bootstrap-ran
```

### 3.7 Create admin accounts

The browser bootstrap does **not** seed accounts (seeding ships known
credentials). After it succeeds, create the initial admin/staff accounts:

- If cPanel Terminal is available, run the seeder once with credentials in
  `.env` (`ADMIN_INITIAL_PASSWORD` + `STAFF_INITIAL_PASSWORD`), then change
  both passwords immediately:

  ```bash
  cd /home/CPANEL_USER/web-cms/backend
  php artisan db:seed --force
  ```

- Without Terminal, create the accounts through the Filament admin after
  bootstrapping a first user manually, or ask the host to run the seeder.

Then, before considering the install complete:

1. Open `https://api.admin.pn-tanahgrogot.go.id/admin/login`.
2. Log in with each created account.
3. Change all initial passwords immediately.
4. Remove or disable accounts that are not needed in production.
5. Confirm no default credentials remain usable.

Do this before sharing the public admin URL with staff.

### 3.8 Configure Next.js Node app from cPanel UI

Open cPanel -> `Setup Node.js App`:

```text
Node.js version:      22+ if available
Application mode:    Production
Application root:    public_html/test.pn-tanahgrogot.go.id
Application URL:     pn-tanahgrogot.go.id
Startup file:        server.js
```

Add environment variables:

```env
NODE_ENV=production
HOSTNAME=127.0.0.1
FRONTEND_URL=https://pn-tanahgrogot.go.id
BACKEND_API_BASE_URL=https://api.pn-tanahgrogot.go.id/api/v1/public
BACKEND_API_SHARED_SECRET=SAME_64_HEX_VALUE_AS_BACKEND_API_SHARED_SECRET_FROM_ENV
SESSION_COOKIE=web-cms-admin-session
CMS_FRONTEND_URL=https://admin.pn-tanahgrogot.go.id
```

`BACKEND_API_SHARED_SECRET` must exactly match backend `.env`
`API_SHARED_SECRET`.

If the same Node.js App UI also includes `NEXT_PUBLIC_BACKEND_API_BASE_URL`, set
it to `https://api.pn-tanahgrogot.go.id/api/v1` for consistency. That value is
still primarily a build-time requirement for the release archive.

If cPanel provides a `PORT` value, keep the cPanel-provided value. Otherwise use
the UI default for the Node app.

Start or restart the Node.js App from the cPanel UI.

### 3.9 Add Cron Jobs from cPanel UI

Open cPanel -> `Cron Jobs` and add the Laravel scheduler:

```cron
* * * * * cd /home/CPANEL_USER/web-cms/backend && /usr/local/bin/php artisan schedule:run >> /home/CPANEL_USER/logs/web-cms-scheduler.log 2>&1
```

If the host shows a different PHP path in MultiPHP Manager or Cron examples,
use that path instead of `/usr/local/bin/php`.

If there is no persistent queue worker support, add the queue fallback.
The app dispatches to three queues (`default`, `updates`, `imports`), so all
three must be listed or updater/import jobs sit in the `jobs` table forever:

```cron
* * * * * cd /home/CPANEL_USER/web-cms/backend && /usr/local/bin/php artisan queue:work --queue=default,updates,imports --stop-when-empty --tries=3 --timeout=900 >> /home/CPANEL_USER/logs/web-cms-queue.log 2>&1
```

`--timeout=900` accommodates long updater jobs (download + extract + migrate).
Set `DB_QUEUE_RETRY_AFTER=1200` in `.env` — it must be strictly greater than
`--timeout` to prevent premature re-release of a still-running job.

### 3.10 Verify in browser

Open:

```text
https://api.pn-tanahgrogot.go.id/api/v1/health
https://api.admin.pn-tanahgrogot.go.id/admin/login
https://pn-tanahgrogot.go.id/
https://pn-tanahgrogot.go.id/berita
```

Then log in to the admin panel and verify:

- Dashboard loads.
- A post can be created or edited.
- Uploaded media appears from `https://api.pn-tanahgrogot.go.id/storage/...`.
- `/cms/dashboard/system-updates` is available for future updates.

### 3.11 Future updates with no terminal

After first install, use the in-app updater:

```text
https://admin.pn-tanahgrogot.go.id/cms/dashboard/system-updates
```

The updater downloads release packages, backs up files, runs migrations and
cache commands from Laravel, and copies backend/frontend files into the cPanel
paths. If `UPDATER_NODE_RESTART_COMMAND` is empty, restart the Node.js App
manually from the cPanel UI after a frontend update.

If the updater is unavailable and there is still no cPanel Terminal, a manual
File Manager upload can replace files, but it cannot safely run migrations or
cache commands. Avoid manual update fallback for releases that require database
migrations.

#### Restarting the Node app without root

The account cannot restart LiteSpeed: `lswsctrl` needs the root-owned master
pid (`/tmp/lshttpd/lshttpd.pid`) and its signals, so `lswsctrl status` already
exits 3 for the account user. After extracting a frontend release, recycle the
Node workers instead — LiteSpeed spawns fresh ones from the new `.next` on the
next request.

The endpoint lives at `<backend>/public/ops-restart-app.php`
(source: `ops/scripts/restart-app.php`) and only signals processes owned by the
account whose working directory is one of the known app roots.

```bash
# one-time provisioning on the host
printf '%s' "$(openssl rand -hex 24)" > ~/.restart-app.token
chmod 600 ~/.restart-app.token

# after every frontend extract
ops/scripts/restart-app.sh --dry-run   # list the workers that would be recycled
ops/scripts/restart-app.sh             # recycle them
```

The token is read from `~/.config/web-cms/restart-token` on the operator
machine; override with `RESTART_TOKEN_FILE` / `RESTART_HOST` (HTTPS only).
Only no arguments (restart) or exactly `--dry-run` (inspect) are accepted;
unknown or extra arguments fail without sending a request. The helper reads
the token into curl through stdin, not its process arguments. The endpoint
answers `403` without the token and `405` for a non-`dry_run` GET.

### 3.12 Private PDF cutover guard (blocked until rehearsed)

Releases that switch PDF delivery to private storage must not be activated on a
host until the per-layout cutover rehearsal is recorded. Do not install a
storage-wide deny from this guide: the rehearsal is operator-owned and is not yet
authorized.

- Contract and evidence manifest:
  [Private PDF host cutover rehearsal](<repo-root>/ops/PDF_CUTOVER_REHEARSAL.md)
- Pre-migration boundary proof:
  [Private PDF host rehearsal (T00)](<repo-root>/ops/PDF_HOST_REHEARSAL.md)
- Release gate (refuses activation without complete per-layout evidence):

```bash
cd backend
php artisan media:pdf-cutover-preflight --manifest=/path/to/cutover-evidence.json
```

---

## 4. Local build before upload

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
php artisan config:clear
php artisan route:clear
php artisan view:clear
php artisan event:clear
cd ..

# Frontend build — MUST be a release build with an explicit browser base
cd frontend
rm -rf .next
npm install
NEXT_PUBLIC_BACKEND_API_BASE_URL=https://api.admin.pn-tanahgrogot.go.id/api/v1 \
FRONTEND_URL=https://pn-tanahgrogot.go.id \
CMS_FRONTEND_URL=https://admin.pn-tanahgrogot.go.id \
NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL=https://api.pn-tanahgrogot.go.id \
  BACKEND_API_BASE_URL=https://api.pn-tanahgrogot.go.id/api/v1/public \
  BACKEND_API_KEY_ID=build-v1 \
  NEXT_PUBLIC_APP_VERSION="$(tr -d '[:space:]' < ../VERSION)" \
  NEXT_PUBLIC_GIT_SHA="$(git rev-parse HEAD)" \
  npm run build:release
cd ..
```

### Build-time browser configuration

`NEXT_PUBLIC_BACKEND_API_BASE_URL` is **inlined into the client JavaScript at
build time**. It must end in `/api/v1` and point at the backend that serves the
frontend.

- Pass it as a process-level variable as shown above. Do **not** edit
  `frontend/.env.local` to repair a release: Next.js resolves
  `.env.production.local` > `.env.local` > `.env.production` > `.env`, so a
  personal `.env.local` silently wins and bakes `http://localhost:8000` into
  the bundle. Changing `.env` in cPanel after upload cannot repair it.
- When an operator intentionally serves the same public site at
  `test.pn-tanahgrogot.go.id`, set
  `FRONTEND_PUBLIC_HOST_ALIASES=test.pn-tanahgrogot.go.id` in both the build
  environment and the Node app's runtime environment. Preserve existing
  comma-separated aliases. Rebuild the frontend: runtime changes alone do not
  update the host-scoped CSP in the built routes manifest.
  This alias shares the configured public backend and routes CMS paths to the
  configured CMS host; it is not an isolated staging environment.
- `BACKEND_API_BASE_URL` (server-only, suffix **`/api/v1/public`**) is used by
  the signed prerender reads during the release build. Pin it explicitly as
  shown; a local dotenv file or the loopback default would otherwise silently
  change the release target. The repository-variable equivalents
  (`PRODUCTION_API_URL` / `NEXT_PUBLIC_BACKEND_API_BASE_URL`) are what
  `release.yml` selects for CI builds — verify those configured values before
  choosing this local target.
- `NEXT_PUBLIC_APP_VERSION` and `NEXT_PUBLIC_GIT_SHA` populate the release
  identity shown at `/cms/dashboard/system-updates`; derive them from `VERSION`
  and the packaged commit as shown so a correctly versioned package cannot
  report a stale or `dev` identity.
- `BACKEND_API_KEY_ID=build-v1` selects `BACKEND_API_BUILD_SHARED_SECRET` for
  signed release prerender reads. It is a different key from the runtime
  `BACKEND_API_SHARED_SECRET`; the wrong combination fails signed reads.
- Export **both** secrets into the process environment as well. `scan-secrets`
  reads them from `process.env`, not from the dotenv files, so a build that
  compiles and prerenders cleanly still exits 1 with
  `No real secrets configured in environment` and the browser artifact receipt
  is never recorded. CI provides them from its protected environment; locally
  read them from `frontend/.env.production` and pass them without echoing.
  Never write the values into the command line or the script itself.

### Validation-only builds are not releasable

`npm run build:validation` runs with `CI_ALLOW_EMPTY_CMS_PRERENDER=1` so it can
build without a reachable backend. Its output is for validation only. Never
upload or distribute it as a production release, and never substitute it when a
release build fails — fix the backend and rebuild instead.

### Artifact verification

`npm run build:release` records `frontend/.next/browser-artifact.json`: the
four selected non-secret origins, the build ID, serialized host-header hash,
and a SHA-256 for every static file. Both API and media resolvers are inspected.
`ops/scripts/cpanel-package.sh` re-verifies that receipt against the compiled
chunks **before creating any archive**, and again on the staged copy. Packaging
fails closed if the compiled browser base is missing, loopback, different from
the selected target, or if any file changed after the receipt was written.

Verify an archive before uploading (the archive name is derived from `VERSION`,
matching the package builder's output):

```bash
bash ops/scripts/cpanel-package.test.sh "web-cms-$(tr -d '[:space:]' < VERSION).tar.gz"
```

Export `FRONTEND_URL`, `CMS_FRONTEND_URL`, `NEXT_PUBLIC_BACKEND_API_BASE_URL`,
`NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL`, and the public signed-read target
(`PRODUCTION_API_URL`, or `BACKEND_API_BASE_URL` when the former is absent) in the
packaging/verification shell as well. Prefixing only the earlier build command
does not preserve those variables for subsequent commands. The caller must
supply them independently; never read expected values from the receipt.
`cpanel-package.sh` validates the compiled bases and header contract before
clearing caches and again on staging. Missing, loopback, cross-target, or stale
inputs fail closed in both monolith and split frontend packaging paths.

### Frontend replacement and rollback

After the replace, warm the pages with `node ops/scripts/warm-crawl.mjs`. The caches
involved and their rollback are in `CACHE.md`.

1. Before replacing, download the current `frontend/` application root and its
   `.next/` assets out of band, and record the active Node.js application root
   and startup file.
2. Upload the verified archive and extract it over the application root so the
   server code and static chunks come from the **same** build. Mixing old and
   new chunks leaves stale behavior behind.
3. Preserve the production environment settings and restart the application
   from the cPanel Node.js UI.
4. In a fresh browser session, open `/cms/login` and confirm no authentication
   request targets `localhost`. A logged-out `auth/user` HTTP 401 is an
   expected unauthenticated response, not a transport regression.
5. To roll back, restore the saved application root and matching assets,
   preserve runtime configuration, restart through cPanel, and re-verify.
   Restoring the pre-fix bundle only returns the previous state — it still
   contains the localhost login defect, so it is not a recovery.

### Official ZIP-only split packages

The official manual-upload artifacts are two ZIPs that contain nothing but the
application roots:

- `web-cms-backend-cpanel.zip` — backend app with a fresh production
  `vendor/` (installed in an isolated staging area, never the dev tree)
- `web-cms-frontend-cpanel.zip` — Next.js standalone server plus
  `.next/static` and `public/`

Build them after the release build above (requires
`frontend/.next/standalone` from `build:release` or `build:cpanel`; make sure
`composer` is on `PATH`):

```bash
python3 ops/scripts/cpanel-split-packages.py
```

Each ZIP gets a `.sha256` sidecar at the repo root. `packages/` is staged only
so Composer's `web-cms/updater` path repository resolves during install and is
never archived. The `web-cms-<VERSION>.tar.gz`/`.zip` monolith remains the
in-app Updater's payload; GitHub releases attach both forms — `release.yml`
builds and verifies the split ZIPs (checksum, forbidden-file guard, and
root-closure checks) alongside the monolith.

Backend packages exclude Vite development markers, temporary downloads, session
files, and `public/storage` media. Preserve the existing production
`public/storage` directory during upload; for a first installation, create the
real directory and configure `PUBLIC_DISK_ROOT` as described above.

If build passes, package files.

---

## 5. Backend upload package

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

## 6. Backend install with cPanel Terminal

Skip this section if cPanel Terminal is unavailable. Use section 3 instead.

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

## 7. Backend .env for cPanel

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
FRONTEND_URL=https://pn-tanahgrogot.go.id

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

SESSION_DRIVER=file
SESSION_LIFETIME=120
SESSION_ENCRYPT=true
SESSION_PATH=/
SESSION_DOMAIN=.admin.pn-tanahgrogot.go.id
SESSION_SECURE_COOKIE=true
SESSION_COOKIE=web-cms-admin-session

SANCTUM_STATEFUL_DOMAINS=admin.pn-tanahgrogot.go.id,api.admin.pn-tanahgrogot.go.id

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

API_SHARED_SECRET=GENERATE_64_CHAR_HEX_SECRET
MYSQLDUMP_BINARY=/usr/bin/mysqldump
BACKUP_RETENTION_DAYS=7
CMS_FRONTEND_URL=https://admin.pn-tanahgrogot.go.id
CMS_API_URL=https://api.admin.pn-tanahgrogot.go.id
```

Generate API secret locally:

```bash
openssl rand -hex 32
```

Use the same value in frontend `BACKEND_API_SHARED_SECRET`. It must exactly match backend `.env` `API_SHARED_SECRET`.

`SESSION_COOKIE` pins the canonical session-cookie name so production does not derive it from `APP_NAME`. It must equal the frontend Node app `SESSION_COOKIE`. After changing it, refresh the cached config so Laravel picks up the new cookie name:

```bash
cd /home/CPANEL_USER/web-cms/backend
php artisan config:cache
```

---

## 8. Backend database setup

Create MySQL DB + user in cPanel:

1. cPanel → MySQL Databases
2. Create database: `web_cms`
3. Create user + strong password
4. Add user to DB with ALL PRIVILEGES
5. Put cPanel-prefixed DB name/user into `.env`

Then run **first-install setup** (migrate; seed once if Terminal is
available). Two paths depending on hosting access:

### 7a. Host WITH Terminal / SSH

```bash
cd /home/CPANEL_USER/web-cms/backend
php artisan migrate --force
php artisan db:seed --force
```

### 7b. Host WITHOUT Terminal / SSH (no-Terminal cPanel)

Use the browser bootstrap runner `ops/bootstrap/migrate.php`. It runs
`key:generate`, `migrate`, and the cache commands in one shot —
no Terminal needed, all driven from cPanel File Manager + a browser.
It does NOT seed; see §3.7 for account creation.

1. Locally, edit `ops/bootstrap/migrate.php` and set `$expectedToken` to a
   random value (`openssl rand -hex 24`).
2. Upload it via cPanel File Manager:
   - split-domain layout → `backend/public/migrate.php`
   - public_html-all-in layout → `public_html/migrate.php`
3. Open once in a browser/curl with the token in the `X-Bootstrap-Token`
   header (never the query string):
   `curl -H "X-Bootstrap-Token: YOUR_TOKEN" https://YOUR_DOMAIN/migrate.php`
4. After SUCCESS, **delete `migrate.php`** via File Manager. The script
   also self-deletes and refuses to run twice (lock file in
   `storage/app/updates/.bootstrap-ran`).

Full steps for the all-in layout are in [§13b](#13b-public_html-all-in-layout-no-ssh-no-subdomain-docroots).

---

Both paths are for the **first install only**. The `db:seed` step (Terminal
path only — the browser bootstrap never seeds) creates bootstrap data
(default admin, roles, settings) and is NOT idempotent — re-running it can
duplicate rows or reset configured values. Do not re-run `db:seed` on
routine deploys.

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

If cPanel Terminal is unavailable, do not run these commands manually. Use the
browser bootstrap in section 3.6 for the first install, then create accounts
per §3.7.

---

## 9. Backend optimize + storage

```bash
cd /home/CPANEL_USER/web-cms/backend

php artisan config:clear
php artisan route:clear
php artisan view:clear
php artisan event:clear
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

If cPanel Terminal is unavailable, the browser bootstrap in section 3.6 runs the
cache commands for the first install.

### Purifier config changes (`backend/config/purifier.php`)

**Any change to `backend/config/purifier.php` stays invisible on the host until
the config cache is rebuilt.** A stale `bootstrap/cache/config.php` keeps the
old allowlist in effect and silently degrades or deletes saved content
(observed 2026-09-27: `AutoFormat.RemoveEmpty` erased freshly inserted tabs
blocks whose panels were still empty, storing `content = ""` — see
`plan/plan-bugfix-tabs-block-not-rendering-v1.1.md`).

After every `backend/config/purifier.php` change — including a manual zip
upload, which must run the same steps as `ops/scripts/cpanel-deploy.sh`:

```bash
php artisan config:clear
php artisan route:clear
php artisan view:clear
php artisan event:clear
php artisan config:cache
```

If config caching is disabled on the host, `php artisan config:clear` suffices.

Behavior pinned by `backend/tests/Feature/PurifierTabsBlockTest.php`:

- `AutoFormat.RemoveEmpty` (enabled for the `post-content` profile) erases **any**
  empty element regardless of its attributes. Block skeletons that may legally
  hold empty children — e.g. the tabs block's `section.wp-tabs__panel` — must
  serialize with minimal non-empty content (the editor emits a `<p><br /></p>`
  placeholder). Do not drop that placeholder contract without reading the
  "Blank-panel serialization" note in `spec/spec-feature-editor-tabs-block.md`.

---

## 10. Frontend cPanel Node app setup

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
pn-tanahgrogot.go.id
```

7. Application startup file:

```text
server.js
```

8. Add env vars:

```env
NODE_ENV=production
HOSTNAME=0.0.0.0
FRONTEND_URL=https://pn-tanahgrogot.go.id
NEXT_PUBLIC_BACKEND_API_BASE_URL=https://api.admin.pn-tanahgrogot.go.id/api/v1
CMS_FRONTEND_URL=https://admin.pn-tanahgrogot.go.id
NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL=https://api.pn-tanahgrogot.go.id
BACKEND_API_BASE_URL=https://api.pn-tanahgrogot.go.id/api/v1/public
BACKEND_API_SHARED_SECRET=SAME_64_HEX_VALUE_AS_BACKEND_API_SHARED_SECRET_FROM_ENV
SESSION_COOKIE=web-cms-admin-session
# Optional, only when the server resolver is unreliable (IP literal):
# BACKEND_API_RESOLVE=104.21.76.100
```

*Note: Do not set `PORT` (Passenger assigns it dynamically). Do not set `HOSTNAME=127.0.0.1` (use `0.0.0.0` to avoid connection issues).*

`BACKEND_API_SHARED_SECRET` must exactly match backend `.env` `API_SHARED_SECRET`.

`SESSION_COOKIE` is server-only and must equal the backend `SESSION_COOKIE`. The proxy resolves it once at process startup, so after changing the value, restart the Node.js App from the cPanel UI so the cookie gate reloads it — no rebuild is needed for a value-only change.

`BACKEND_API_RESOLVE` is optional. Set it to an IP literal (for example the Cloudflare edge IP the API hostname resolves to) when the hosting server resolver is unreliable: server-side signed reads then connect to that IP for the API host while the hostname still serves TLS verification and the `Host` header. Restart the Node.js App after changing it, and remove it once the server DNS is trustworthy.


---

## 11. Frontend build (local, then upload via cPanel File Manager)

No SSH required. Build the frontend on your local machine, then upload the output:

```bash
# local machine
cd /Users/macbook/Developer/php/web-cms/frontend
npm ci
rm -rf .next
npm run build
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
package-lock.json # required by npm ci on the server
```

Then in cPanel app root, make sure startup file still points to:

```text
server.js
```

---

## 12. Cron jobs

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

Queue worker on shared cPanel is tricky. The app dispatches to three queues
(`default`, `updates`, `imports`); all three must be covered or updater/import
jobs never get processed.

Preferred if cPanel supports persistent processes / Supervisor: run:

```bash
cd /home/CPANEL_USER/web-cms/backend
php artisan queue:work --queue=default,updates,imports --tries=3 --timeout=900
```

If no persistent worker support, use cron fallback every minute:

```cron
* * * * * cd /home/CPANEL_USER/web-cms/backend && /usr/local/bin/php artisan queue:work --queue=default,updates,imports --stop-when-empty --tries=3 --timeout=900 >> /home/CPANEL_USER/logs/web-cms-queue.log 2>&1
```

Set `DB_QUEUE_RETRY_AFTER=1200` in `.env` — it must be strictly greater than
`--timeout` to prevent premature re-release of a still-running job.

---

## 13. Deployment update sequence

Preferred production path: use GitHub Release packages + in-app updater at `/cms/dashboard/system-updates`.

Required release assets:

```text
web-cms-{version}.tar.gz
web-cms-{version}.sha256
manifest.json
```

Required backend `.env` for updater:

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
8. In cPanel Terminal, if available, run the required Artisan deploy commands for the release. If Terminal is unavailable, use the in-app updater for DB migrations/caches; pure File Manager upload cannot safely run migrations.
9. Restart the Node.js App from cPanel UI.

If cPanel memory is low, build frontend locally, upload `.next/standalone`, `.next/static`, `public`, `package.json`, and `package-lock.json`, then restart Node app.

---

## 14. Smoke tests after deploy

For the canonical CMS session-authentication smoke flow (login → `/api/v1/auth/user` → `/cms/dashboard` → cookie-expiry redirect), see [CMS session authentication in `DEPLOYMENT.md`](DEPLOYMENT.md#cms-session-authentication). Run it after any change to `SESSION_COOKIE` or session handling.

Backend:

```bash
curl -I https://api.pn-tanahgrogot.go.id
curl https://api.pn-tanahgrogot.go.id/api/v1/health
curl -I https://api.admin.pn-tanahgrogot.go.id/admin/login
```

Frontend:

```bash
curl -I https://pn-tanahgrogot.go.id
curl -I https://pn-tanahgrogot.go.id/berita
curl -I https://pn-tanahgrogot.go.id/jadwal-sidang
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
4. `public_html/storage/.htaccess` ships in the package (handler denial plus
   `Options -Indexes`). It must NOT deny the whole directory: `PUBLIC_DISK_ROOT`
   points here, so a blanket deny would 403 every image and PDF.
5. Copy `ops/cpanel.env.template` to `public_html/src/.env`. Fill in:
   - `APP_KEY` (generate locally with `php artisan key:generate --show`)
   - `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`
   - `API_SHARED_SECRET` (≥32 chars)
   - `PUBLIC_DISK_ROOT=/home/CPANEL_USER/public_html/storage`
   - `UPDATER_BACKEND_PATH=/home/CPANEL_USER/public_html/src`
   - `UPDATER_FRONTEND_PATH=/home/CPANEL_USER/public_html/frontend`
6. Run migrations via `migrate.php`:
   - Edit `ops/bootstrap/migrate.php` and set `$expectedToken` to a random string.
   - Upload it to `public_html/migrate.php`.
   - Open `https://YOURDOMAIN/migrate.php` ONCE with header
     `X-Bootstrap-Token: YOUR_TOKEN`.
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
- `storage/.htaccess` denies directory listing and script handlers (`.php`,
  `.phtml`, `.phar`, `.cgi`, `.pl`, `.py`, `.sh`) while keeping media readable.
- `migrate.php` self-deletes after success and uses a token + lock file.

---

## 15. Common cPanel problems

### 500 error after upload

Run:

```bash
cd /home/CPANEL_USER/web-cms/backend
php artisan config:clear
php artisan route:clear
php artisan view:clear
php artisan event:clear
php artisan config:cache
chmod -R 775 storage bootstrap/cache
```

Check:

```text
storage/logs/laravel.log
cPanel Errors page
```

**No Terminal / SSH?** Use `ops/bootstrap/recover-500.php` instead: upload it
to `backend/public/`, hit it once with `curl -H "X-Bootstrap-Token: …"`, and
it deletes the stale `bootstrap/cache/*.php` + compiled views, fixes
permissions, runs the clears in-process, prints the `laravel.log` tail for
diagnosis, then self-deletes. (File Manager alone also works for the core
fix: delete `bootstrap/cache/*.php` and `storage/framework/views/*.php`.)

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
BACKEND_API_SHARED_SECRET=SAME_64_HEX_VALUE_AS_BACKEND_API_SHARED_SECRET_FROM_ENV
```

`BACKEND_API_SHARED_SECRET` must exactly match backend `.env` `API_SHARED_SECRET`.

Check backend env:

```env
API_SHARED_SECRET=GENERATE_64_CHAR_HEX_SECRET
FRONTEND_URL=https://pn-tanahgrogot.go.id
SANCTUM_STATEFUL_DOMAINS=admin.pn-tanahgrogot.go.id,api.admin.pn-tanahgrogot.go.id
SESSION_DOMAIN=.admin.pn-tanahgrogot.go.id
```

### Build fails with `ENOTEMPTY .next/server`

macOS/local cleanup:

```bash
cd frontend
rm -rf .next
npm run build
```

Usually caused by hidden files like `.DS_Store` inside `.next`.

### Hosting has no Node.js app support

Options:

1. Host Laravel backend on cPanel, deploy frontend to Vercel or VPS.
2. Ask provider to enable Node.js Application support.
3. Convert frontend to static export only if all dynamic requirements are compatible. Current project is not configured for this.

---

## 16. Security checklist

- `APP_ENV=production`
- `APP_DEBUG=false`
- Strong `APP_KEY`
- Strong `API_SHARED_SECRET` 64 hex chars
- Strong DB password
- Seeded/default account passwords changed and unused seeded users disabled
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

## 17. Minimal file upload checklist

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
frontend/package-lock.json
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
frontend/package-lock.json
```

Do not upload:

```text
frontend/node_modules
frontend/.git
```

---

## 18. Rollback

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
php artisan config:clear
php artisan route:clear
php artisan view:clear
php artisan event:clear
php artisan config:cache
php artisan route:cache
php artisan queue:restart
```

Restart Node app from cPanel UI.

## CMS origin isolation cutover

### Approval and readiness gates

`OPERATOR_APPROVAL_REQUIRED`: obtain separate approval for DNS/TLS changes,
production environment edits, deployment, and session revocation. Confirmation
of the existing driver is not permission to change it or delete its contents.
The operator confirmed `SESSION_DRIVER=file` and `backend/.env` as the source of
truth on 2026-10-20. Verify effective Laravel configuration: a cached config or
server-injected variable can differ from the file. Never print the entire env or
cached configuration, which contains secrets.

Before modifying cookies or session configuration, pause CMS traffic and workers
that can initiate a cutover, and require **no active updater nonce**, staging
operation, or pending cutover. Finish or cancel through the existing control
plane. A nonce is bound to its authenticated session; do not assume it survives
logout, cookie/domain changes, config reload, or session revocation. Retain an
independent cPanel recovery path. Do not rotate the updater nonce HMAC key as a
side effect of this change.

The following non-secret identities must match the selected build and runtime:

| Role | Required value |
| --- | --- |
| Public Next frontend (`FRONTEND_URL`) | `https://pn-tanahgrogot.go.id` |
| CMS Next frontend (`CMS_FRONTEND_URL`) | `https://admin.pn-tanahgrogot.go.id` |
| Public Laravel identity (`APP_URL`) and public media origin | `https://api.pn-tanahgrogot.go.id` |
| CMS Laravel/Filament and `CMS_API_URL` | `https://api.admin.pn-tanahgrogot.go.id` |
| Browser admin build base | `https://api.admin.pn-tanahgrogot.go.id/api/v1` |
| `NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL` | `https://api.pn-tanahgrogot.go.id` |
| Node signed-read base | `https://api.pn-tanahgrogot.go.id/api/v1/public` |

Both frontend hosts use the same Node root/process and immutable build. Both API
hosts use the same Laravel deployment; do not create a second session store.
`SANCTUM_STATEFUL_DOMAINS` contains only the CMS frontend/API hosts.
`SESSION_COOKIE=web-cms-admin-session`, `SESSION_DOMAIN=.admin.pn-tanahgrogot.go.id`,
and secure/encrypted cookies must be effective. App cache may be file or database;
queue and `UPDATER_V2_NONCE_CACHE_STORE` must independently be database.

Require valid DNS and TLS for all four hosts. Preserve the actual Host and HTTPS
scheme through cPanel/Apache; Laravel deliberately does not trust forwarded Host
or forwarded scheme for the auth boundary. Verify Next self-origin maintenance
rewrites under both hosts. Inspect the effective Apache/CDN **and** Next CSP:
multiple policies intersect; a restrictive upstream policy is not overridden by
Next headers. The public policy may permit translation; the CMS policy must not.

Before packaging, explicitly supply the four selected release origins and public
signed-read base. The version-2 `browser-artifact.json` receipt pins the origins,
build ID, static hashes, and serialized host headers. Never derive expected
packaging targets from the receipt being checked. Rebuild if a pinned value
changes; editing Node environment variables cannot fix baked browser URLs/CSP.
Validation-only prerender output is not releasable. Archives must contain no
dotenv files, persisted sessions, uploaded media, or private application data.

Set `UPDATER_SMOKE_BASE_URL` to the public Next frontend, not an API host.
`UPDATER_V2_VERIFY_HOMEPAGE_CONTENT_MARKER` must match actual served homepage
content; verify it in rehearsal, not just against the template.
`UPDATER_V2_VERIFY_STATIC_ASSET_PATH=/assets/pn-tanah-grogot-logo.png` must return
direct 2xx. Shared `/api/health` must work on both Next hosts; `/api/public/*`
remains public-host-only. Do not refactor the sealed updater to perform this cutover.

### Discover the effective session store

Run read-only discovery from the deployed backend, using the production PHP
version and account. This prints only the driver and configured session path:

```bash
php artisan tinker --execute='dump(config("session.driver"), config("session.files"));'
```

Record the driver, canonical configured path (or database connection/table for a
database driver), ownership, release/build IDs, and frozen-traffic time in the
operator record. Do not record session filenames, payloads, or IDs. Back up code,
configuration, and database privately before cutover. If policy requires a
session-store backup, restrict it as credential material; never ship it or use
it to restore revoked identities. Stop on a driver mismatch: do not switch stores
to make this runbook match. Clear only config/route/view/event caches when
needed; do not use the database-dependent aggregate cache-clear command.

### Approved revocation and legacy-cookie cleanup

**Operator only; never run automatically during build or deployment.** Obtain a
new explicit `SESSION_REVOCATION_APPROVED` decision after CMS traffic is frozen
and the effective store has been identified. Revocation forces all browser users
to log in again. Preserve `personal_access_tokens`: SIPP bearer tokens and other
personal access tokens are not browser sessions.

For the confirmed file driver, review this PHP body in a trusted Laravel console
before execution. Set the two approval/path placeholders yourself; this example
intentionally refuses custom paths, symlinked directories, unexpected entries,
or a driver mismatch. For a custom configured session path, stop for a separately
reviewed procedure instead of broadening deletion scope.

```php
$approval = 'NOT_APPROVED';
$approvedDirectory = '/operator/must/confirm/absolute/backend/storage/framework/sessions';
if ($approval !== 'SESSION_REVOCATION_APPROVED' || config("session.driver") !== 'file') {
    throw new RuntimeException('Session revocation is not approved for this store.');
}
$configured = rtrim((string) config("session.files"), DIRECTORY_SEPARATOR);
$directory = realpath($configured);
$expected = base_path('storage/framework/sessions');
if ($directory === false || $directory !== $configured || $directory !== $expected
    || $directory !== $approvedDirectory || is_link($configured) || !is_dir($directory)) {
    throw new RuntimeException('Session directory requires operator review.');
}
$files = [];
foreach (new DirectoryIterator($directory) as $entry) {
    if ($entry->isDot()) {
        continue;
    }
    if ($entry->isLink() || !$entry->isFile()) {
        throw new RuntimeException('Unexpected session-directory entry; nothing deleted.');
    }
    if ($entry->getFilename() === '.gitignore') {
        continue;
    }
    if (!preg_match('/^[A-Za-z0-9]{40}$/D', $entry->getFilename())) {
        throw new RuntimeException('Unexpected session filename; nothing deleted.');
    }
    $files[] = $entry->getPathname();
}
// CMS traffic must remain frozen: do not run concurrently with session writers.
foreach ($files as $file) {
    if (is_link($file) || !is_file($file) || !unlink($file)) {
        throw new RuntimeException('Revocation incomplete; keep traffic frozen.');
    }
}
echo 'Revoked browser sessions: '.count($files).PHP_EOL;
```

For a separately confirmed **database** deployment, instead verify the effective
session connection and table, schema, row scope, and private backup; obtain the
same revocation approval, then remove only browser-session rows in that verified
table under a transaction while traffic is paused. Never delete users or
`personal_access_tokens`, never assume the default connection/table, and never
apply the file procedure to a database deployment. Other drivers require their
own reviewed revocation procedure; changing the driver is not revocation.

Use the approved legacy-cookie expiry navigation on both public and CMS hosts.
Expire `web-cms-session` and `XSRF-TOKEN` for the historical host-only cookies and
parent-domain cookies (including `.pn-tanahgrogot.go.id`, Path `/`). A response
cannot delete another host's host-only cookie: navigate to each host that issued
one and verify expiry there. Remove stale public/API host cookies as applicable;
do not create replacement CMS cookies on public hosts. Verify the new
`web-cms-admin-session` and new XSRF cookie belong only to the CMS cookie family
`.admin.pn-tanahgrogot.go.id`. Require **forced CMS re-login**, even if an old tab
still appears authenticated. Do not treat cookie expiry alone as server-side
revocation.

### Rehearsal, release decision, and coordinated rollback

Keep **translation only after browser verification** as an explicit gate. With a
fresh browser profile and a profile containing legacy cookies, verify public
navigation never receives CMS credentials, public CMS-document redirects use
307/private-no-store and preserve queries, and stable `www` redirects remain
308. Verify CMS login/logout/CSRF, signed previews, public media, unknown-host
denial, maintenance retry, and both health paths. Test public translation and
third-party media against the effective combined CSP; CMS must remain free of
translation scripts and their permissions. Verify stateless SIPP token imports
on the CMS API host without a browser Origin. Test updater login/nonce flow only
after a fresh CMS login; do not resume an old nonce.

Record real hosting rehearsal results, security-advisory status, all test/build
gates, the inherited test skip disposition, and operator sign-off. Local fixture
proof does not establish production DNS/TLS, Apache policy, or hosting readiness.
Do not generate or publish the final distribution ZIP while these gates remain
unverified. No SQL delta is required solely for this origin/session change;
recheck migration/schema changes before final packaging.

On failure, keep CMS traffic paused and obtain rollback approval. Restore the
matching frontend/backend code and their coordinated origin/cookie environment,
reload Laravel config and restart the same Node process. Verify host/CSP/auth
boundaries again before resuming traffic. **Never restore revoked session IDs**,
old session-store backups, or a parent-domain session cookie; require fresh
logins on the isolated CMS. If the previous release cannot maintain isolation,
keep CMS unavailable and escalate rather than broaden CORS/cookie scope or
re-enable the public authentication surface. Preserve bearer tokens and record
partial revocation/rollback failures without logging IDs.
