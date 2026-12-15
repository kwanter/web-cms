# Environment Matrix

Default production target: cPanel shared hosting with split frontend/backend origins.

Recommended origins:

- Public frontend: `https://pn-tanahgrogot.go.id/`
- CMS frontend: `https://admin.pn-tanahgrogot.go.id/`
- Public API/media: `https://api.pn-tanahgrogot.go.id/`
- CMS API/Filament: `https://api.admin.pn-tanahgrogot.go.id/`
- Filament admin: `https://api.admin.pn-tanahgrogot.go.id/admin`
- Public API base: `https://api.pn-tanahgrogot.go.id/api/v1/public`

For this deployment, follow the [CMS origin isolation cutover](CPANEL_DEPLOYMENT.md#cms-origin-isolation-cutover).
The operator confirmed `SESSION_DRIVER=file`, with `backend/.env` as the source
of truth. This is not authorization to change production configuration or revoke sessions.

## Shared URL Contract

| Variable | App | Required | Example | Notes |
| --- | --- | --- | --- | --- |
| `APP_URL` | backend | yes | `https://api.pn-tanahgrogot.go.id` | Public API/media identity, not the CMS authentication origin. |
| `FRONTEND_URL` | backend, frontend | yes | `https://pn-tanahgrogot.go.id` | Public frontend; also a build-time host/CSP input. |
| `FRONTEND_PUBLIC_HOST_ALIASES` | frontend build + runtime | no | `test.pn-tanahgrogot.go.id` | Comma-separated extra public hostnames (e.g. staging rehearsal). Baked into CSP rules at build and classified as public at runtime. |
| `CMS_FRONTEND_URL` | backend, frontend | yes | `https://admin.pn-tanahgrogot.go.id` | CMS host/CSP input at build and runtime; exact credentialed CORS origin. |
| `CMS_API_URL` | backend/runner | yes | `https://api.admin.pn-tanahgrogot.go.id` | Clean CMS origin for token instructions and default SIPP push target. |
| `NEXT_PUBLIC_BACKEND_API_BASE_URL` | frontend build | yes | `https://api.admin.pn-tanahgrogot.go.id/api/v1` | Credentialed browser API; never derive from public reads. |
| `NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL` | frontend build | yes | `https://api.pn-tanahgrogot.go.id` | Public media without a path. |
| `BACKEND_API_BASE_URL` | frontend | yes | `https://api.pn-tanahgrogot.go.id/api/v1/public` | Public API base consumed by the Next.js frontend. |
| `BACKEND_API_RESOLVE` | frontend runtime | no | `104.21.76.100` | IP literal that replaces DNS for the `BACKEND_API_BASE_URL` host (shared hosting with an unreliable resolver). Hostname still used for TLS and `Host`. Unset once the host DNS is trustworthy. |
| `SENTRY_LARAVEL_DSN` | backend | no | Sentry project DSN (EU region) | Empty = error tracking off. Set on prod only; local/CI stay empty. Verify with `php artisan sentry:test`. |
| `SENTRY_ERROR_SAMPLE_RATE` | backend | no | `1.0` | Fraction of errors reported (1.0 = all). |
| `SENTRY_TRACES_SAMPLE_RATE` | backend | no | `0.1` | Performance-trace sampling; keep low on shared hosting. |
| `API_SHARED_SECRET` | backend | yes | 64 hex chars | HMAC secret for signed public API requests. |
| `BACKEND_API_SHARED_SECRET` | frontend | yes | same 64 hex chars | Must match backend `API_SHARED_SECRET`. |
| `API_LEGACY_QUERY_BINDING` | backend | no | `dual` | Legacy runtime signature query binding: `off`, `dual`, or `on`. Rollout: deploy `dual`, restart the Node frontend so it signs the canonical query, watch for 401s, then set `on`. Rolling back to `off` requires redeploying a pre-binding frontend release, because the current frontend signs bound only. |

Generate shared API secret:

```bash
openssl rand -hex 32
```

The shared API secret is not part of the 2026-11-20 credential exposure. For the
exposed Google and SIPP keys, the two account passwords, and the `office-sync`
token, see the [credential rotation runbook](SECURITY-ROTATION-2026-11-20.md).

## Backend Variables

| Variable | Example | Notes |
| --- | --- | --- |
| `APP_ENV` | `production` | Required in production. |
| `APP_DEBUG` | `false` | Must be false in production. |
| `APP_URL` | `https://api.pn-tanahgrogot.go.id` | Public API/media origin; Filament uses the CMS API host. |
| `FRONTEND_URL` | `https://pn-tanahgrogot.go.id` | Public frontend origin. |
| `CMS_FRONTEND_URL` | `https://admin.pn-tanahgrogot.go.id` | Exact CMS frontend origin used for credentialed CORS and stateful SPA authentication. |
| `DB_CONNECTION` | `mysql` | Production default. |
| `DB_HOST` | `localhost` | Typical cPanel MySQL host. |
| `DB_PORT` | `3306` | Standard MySQL port. |
| `DB_DATABASE` | `CPANELUSER_web_cms` | cPanel-prefixed database name. |
| `DB_USERNAME` | `CPANELUSER_web_cms` | cPanel-prefixed database user. |
| `DB_PASSWORD` | `change-me` | Strong production database password. |
| `SESSION_DRIVER` | `file` | Operator-confirmed production value; verify effective config before any cutover. |
| `SESSION_ENCRYPT` | `true` | Required production hardening. |
| `SESSION_DOMAIN` | `.admin.pn-tanahgrogot.go.id` | Scopes the CMS session to admin hosts; must not cover public hosts. |
| `SESSION_SECURE_COOKIE` | `true` | HTTPS-only cookies. |
| `SESSION_COOKIE` | `web-cms-admin-session` | CMS-only session-cookie name. Must equal the frontend `SESSION_COOKIE`. After changing it, refresh the config cache (`php artisan config:cache`). |
| `SANCTUM_STATEFUL_DOMAINS` | `admin.pn-tanahgrogot.go.id,api.admin.pn-tanahgrogot.go.id` | Required for Sanctum SPA auth. Do not include public hosts. |
| `TRUSTED_PROXIES` | `127.0.0.1,10.0.0.0/8` | Comma-separated proxy IPs/CIDRs terminating client connections. Required when a proxy/CDN fronts the host — see [Behind a proxy/CDN](#behind-a-proxycdn). |
| `CACHE_STORE` | `file` | App cache may use file or database; independent of sessions and nonce rate limits. |
| `UPDATER_V2_NONCE_CACHE_STORE` | `database` | Required production nonce rate-limit store even when app cache is file. |
| `QUEUE_CONNECTION` | `database` | Required for scheduled/background work. |
| `FILESYSTEM_DISK` | `public` | Required for uploaded media exposed through `/storage`. |
| `MAIL_MAILER` | `smtp` | Use real SMTP in production. |
| `MAIL_HOST` | `mail.pn-tanahgrogot.go.id` | SMTP host. |
| `MAIL_PORT` | `587` | SMTP port. |
| `MAIL_USERNAME` | `no-reply@pn-tanahgrogot.go.id` | SMTP username. |
| `MAIL_PASSWORD` | `change-me` | SMTP password. |
| `MAIL_FROM_ADDRESS` | `no-reply@pn-tanahgrogot.go.id` | Sender address. |
| `MAIL_FROM_NAME` | `PN Tanah Grogot CMS` | Sender name. |
| `STATUS_PAGE_TOKEN` | 64 hex chars or blank | v1.3.2 status page auth. Sent via `X-Status-Token` header (v1.3.2 changed from URL query param). Leave blank to disable. |
| `MYSQLDUMP_BINARY` | `/usr/bin/mysqldump` | Used by `php artisan database:backup`; cPanel path may differ. |
| `BACKUP_RETENTION_DAYS` | `7` | Removes old backup artifacts automatically. |

### Behind a proxy/CDN

If a reverse proxy or CDN terminates client connections in front of the backend
(cPanel LiteSpeed/Apache, Cloudflare, an nginx VPS front), set `TRUSTED_PROXIES`
in `backend/.env` to the comma-separated proxy IPs/CIDRs, e.g.
`TRUSTED_PROXIES=127.0.0.1,10.0.0.0/8`. Unset behind a proxy, Laravel sees every
request as coming from the proxy IP: rate-limit buckets collapse to one shared
bucket (an attacker can lock out all logins platform-wide) and logs record the
proxy instead of the client.

Verify after setting: hit the backend from an external network and confirm
`$request->ip()` returns the real client address, not the proxy address — e.g.
check the IP recorded in `storage/logs/laravel*.log` after a login attempt, or
log `$request->ip()` from a temporary middleware.

## Frontend Node.js App Variables

| Variable | Example | Notes |
| --- | --- | --- |
| `NODE_ENV` | `production` | Required by the standalone Node process. |
| `PORT` | `3000` | Use cPanel-injected port if Setup Node.js App provides one. |
| `HOSTNAME` | `127.0.0.1` | Keep standalone server bound to localhost unless cPanel requires otherwise. |
| `FRONTEND_URL` | `https://pn-tanahgrogot.go.id` | Public frontend origin. |
| `CMS_FRONTEND_URL` | `https://admin.pn-tanahgrogot.go.id` | Must match the origin pinned in the build receipt. |
| `NEXT_PUBLIC_BACKEND_API_BASE_URL` | `https://api.admin.pn-tanahgrogot.go.id/api/v1` | Build-time; changing runtime env cannot change browser chunks. |
| `NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL` | `https://api.pn-tanahgrogot.go.id` | Build-time; public media must stay outside the CMS cookie family. |
| `BACKEND_API_BASE_URL` | `https://api.pn-tanahgrogot.go.id/api/v1/public` | Public API base. |
| `BACKEND_API_SHARED_SECRET` | same as backend secret | Must match backend `API_SHARED_SECRET`. |
| `SESSION_COOKIE` | `web-cms-admin-session` | Server-only. Must equal backend `SESSION_COOKIE`; the proxy gates `/cms/dashboard` on this cookie's presence. A value change only needs a Node process restart — no rebuild. |

### `SESSION_COOKIE` equality requirement

The backend `SESSION_COOKIE` and the frontend Node `SESSION_COOKIE` must be the same string. The Laravel session cookie and the Next.js proxy cookie gate must agree, or `/cms/dashboard` redirects to the login page even when the user is authenticated. Source-code changes to the proxy require a frontend rebuild/redeploy; runtime value changes require a backend `php artisan config:cache` refresh and a frontend Node process restart.

## Updater Variables

| Variable | Example | Notes |
| --- | --- | --- |
| `APP_VERSION` | leave unset | Current deployed version. Leave unset — `config/updater.php` falls back to the `VERSION` file shipped in the release package (single source of truth). |
| `UPDATER_ENABLED` | `true` | Enables admin updater. |
| `UPDATER_DRIVER` | `cpanel` | cPanel file-copy updater. |
| `UPDATER_GITHUB_REPO` | `kwanter/web-cms` | GitHub release source. |
| `UPDATER_GITHUB_TOKEN` | blank or token | Required only for private repos/rate limit. |
| `UPDATER_BASE_PATH` | `/home/CPANEL_USER/web-cms` | Base app dir. |
| `UPDATER_BACKEND_PATH` | `/home/CPANEL_USER/web-cms/backend` | Backend app path. |
| `UPDATER_FRONTEND_PATH` | `/home/CPANEL_USER/web-cms/frontend` | Frontend app path. |
| `UPDATER_STAGING_PATH` | `/home/CPANEL_USER/web-cms/backend/storage/app/updates/staging` | Package extraction path. |
| `UPDATER_BACKUP_PATH` | `/home/CPANEL_USER/web-cms/backend/storage/app/updates/backups` | File backup path. |
| `UPDATER_BACKUP_COMMAND` | `php artisan database:backup` | DB backup before install. |
| `UPDATER_NODE_RESTART_COMMAND` | blank | Optional: exact `cloudlinux-selector restart --json --interpreter nodejs --app-root <absolute-path>` shape only; otherwise leave blank and restart the Node app from the cPanel UI. |
| `UPDATER_SMOKE_BASE_URL` | `https://api.pn-tanahgrogot.go.id` | Smoke-check base URL. |
| `UPDATER_SMOKE_PATHS` | `/api/v1/health,/admin/login` | Comma-separated smoke paths. |

## Placement

cPanel layout:

- Backend env file: `/home/CPANEL_USER/web-cms/backend/.env`
- Frontend env vars: cPanel `Setup Node.js App` environment variables
- Backend document root: `/home/CPANEL_USER/web-cms/backend/public`
- Frontend app root: `/home/CPANEL_USER/web-cms/frontend`
- Frontend startup file: `server.js` (the cPanel package flattens Next standalone output into the frontend root)
- Scheduler cron: see `ops/cron/web-cms-scheduler.cron.example`

VPS/reverse-proxy alternatives:

- Apache vhost template: `ops/apache/web-cms-vhost.conf.example`
- systemd service template: `ops/systemd/web-cms-frontend.service.example`
- Supervisor template: `ops/supervisor/backend-queue.conf.example`

### Queue names (VPS Supervisor)

The backend dispatches jobs to three named queues. A worker that only listens
on `default` will leave update and import jobs queued forever:

| Queue     | Producer                                              | Config                       |
|-----------|-------------------------------------------------------|------------------------------|
| `default` | general jobs                                          | Laravel default              |
| `updates` | `RunSystemUpdate` (in-app updater)                    | `UPDATER_QUEUE` (default `updates`) |
| `imports` | WordPress media import (`WordPressImportController`)  | hardcoded `imports`          |

`ops/supervisor/backend-queue.conf.example` runs one worker program covering
all three: `--queue=default,updates,imports`. If you prefer one program per
queue (e.g. to scale `imports` independently), run three Supervisor programs
each listening on a single queue — but every queue must be covered.

The cPanel cron fallback now drains all three queues:
`queue:work --queue=default,updates,imports`. Set `DB_QUEUE_RETRY_AFTER=1200`
and `--timeout=900` so long updater jobs are not prematurely re-released.

## Cross-origin CMS auth alignment

The Filament/CMS admin uses **stateful Sanctum cookie auth across two origins**
(the Next.js frontend and the Laravel API). Credentialed auth only works when
these values line up. A mismatch does not error clearly — it surfaces as silent
`401` (unauthenticated) or `419` (CSRF token mismatch) responses that are hard
to diagnose.

| Value | Where | Must satisfy |
| --- | --- | --- |
| `FRONTEND_URL` | backend | Public frontend identity for canonical and preview URLs. It is not the credentialed CMS CORS origin. |
| `CMS_FRONTEND_URL` | backend | Exact CMS SPA origin and the only credentialed CORS origin. Must be `https` in production; if unset, cross-origin credentialed requests are denied (fail closed). |
| `SANCTUM_STATEFUL_DOMAINS` | backend | Comma-separated CMS frontend/API host list. Include both admin hosts and exclude public hosts. |
| `SESSION_COOKIE` | backend + frontend | The backend and frontend must use the CMS-only cookie name `web-cms-admin-session`; the proxy must never accept the legacy `web-cms-session` name. |
| `SESSION_DOMAIN` | backend | `.admin.pn-tanahgrogot.go.id` covers the CMS frontend and nested API without covering public hosts. |

### Example (split-domain production)

```
APP_URL=https://api.pn-tanahgrogot.go.id
FRONTEND_URL=https://pn-tanahgrogot.go.id
CMS_FRONTEND_URL=https://admin.pn-tanahgrogot.go.id
SANCTUM_STATEFUL_DOMAINS=admin.pn-tanahgrogot.go.id,api.admin.pn-tanahgrogot.go.id
SESSION_COOKIE=web-cms-admin-session    # frontend SESSION_COOKIE must equal this
SESSION_DOMAIN=.admin.pn-tanahgrogot.go.id
```

### Enforcement

- **Boot-time:** in production, `AppServiceProvider::boot()` throws if
  `CMS_FRONTEND_URL` is unset/non-https or its host is missing from
  `SANCTUM_STATEFUL_DOMAINS`, or if the session domain covers a public host. The
  app refuses to serve web requests with a broken auth config rather than
  failing silently at login. Console commands (e.g. `config:cache` during deploy)
  are exempt so a not-yet-set value cannot brick a deploy step.
- **Pre-deploy:** run `php artisan auth:doctor` to print the resolved values and
  validate the alignment before deploying. Exits non-zero on any mismatch.
- The resolution and validation logic lives in one place:
  `app/Support/AuthOriginConfig.php` (consumed by both `config/cors.php` and the
  boot check), so the CORS origin and the validated invariant can never diverge.
