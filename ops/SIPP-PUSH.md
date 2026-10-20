# SIPP Push Sync (office LAN → production)

## Why this exists

The production hosting cannot open a TCP connection to the SIPP web, and on the
office network `sipp.pn-tanahgrogot.go.id` resolves to SIPP's **LAN** address
(`192.168.5.11`) — its public address (`38.210.84.2:443`) is unreachable from
both the hosting and the LAN machines tested on 2026-10-15. Until the network
path is fixed, schedules and statistics are fetched **from a machine inside the
office LAN** and pushed to production over HTTPS.

Nothing else changes: the push import applies exactly the same reconciliation
as a local sync (upsert, `last_seen_at` bump, deactivate rows a confident fetch
no longer returns, `IntegrationRun` record, public-cache invalidation).

## The runner machine

Nothing is uploaded to the hosting. Pick a machine **inside the office LAN**
that:

* resolves `sipp.pn-tanahgrogot.go.id` to the LAN address and reaches it on
  port 443, and
* has outbound internet to `api.admin.pn-tanahgrogot.go.id`, and
* runs **PHP 8.3+ CLI** with `curl`, `mbstring`, `openssl`, `json`, plus a PDO
  driver for its staging database (`pdo_mysql` or `pdo_sqlite`).

Good choices: an always-on office PC, a mini PC, or a VM/NAS in the LAN. The
SIPP server itself only works if PHP 8.3 is installed alongside its PHP 5.6
(CI3) stack. MikroTik or similar routers cannot run it.

Two blockers bite every runner on this network. Both were hit and solved on the
deployed instance (see below) — budget for them up front:

1. **The SSRF guard rejects the LAN address.** `SafeOutboundUrl` refuses
   private/reserved addresses by design, so every SIPP fetch fails with
   `URL tidak boleh mengarah ke alamat privat/internal` until the host is
   opted out:

   ```dotenv
   OUTBOUND_ALLOWED_PRIVATE_HOSTS=sipp.pn-tanahgrogot.go.id
   ```

   The exemption is exact-host and only covers RFC1918/ULA space: loopback and
   link-local stay rejected, and the DNS pin plus the redirect ban still apply.
   Leave it unset anywhere the host resolves publicly.

2. **The trust store may not validate SIPP's certificate.** The SIPP cert chains
   to Let's Encrypt's `YR1` intermediate under the newer ISRG root
   `Root YR`, and the server sends **only its leaf**. A trust store that predates
   that root fails with `SSL certificate problem: unable to get local issuer
   certificate`. Build a runner-local bundle (system bundle + `YR1` + `Root YR`
   from the leaf's AIA URL, which serves DER) and point PHP at it:

   ```bash
   php -d curl.cainfo=/opt/web-cms-runner/ca/full-bundle.pem \
       -d openssl.cafile=/opt/web-cms-runner/ca/full-bundle.pem \
       artisan sipp:push …
   ```

   This stays inside the runner directory — no system trust store change.

## Staging database

The runner only stages rows before pushing, so any PDO driver works. Prefer
SQLite when the PHP build has `pdo_sqlite`:

```bash
touch database/database.sqlite   # DB_CONNECTION=sqlite
php artisan migrate --force
```

Where it does not (the PN Tanahgrogot production server runs PHP 8.4 with only
`pdo_mysql`), create a dedicated MySQL database and user instead:

```bash
CREATE DATABASE web_cms_runner CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'web_cms_runner'@'localhost' IDENTIFIED BY '<generated>';
GRANT ALL PRIVILEGES ON web_cms_runner.* TO 'web_cms_runner'@'localhost';
```

## Deployed instance

The runner for PN Tanah Grogot lives on `192.168.5.14` (`production-server`):

| Item | Value |
|---|---|
| Payload | `/opt/web-cms-runner/backend` (backend tree + `vendor`, no frontend) |
| Owner | system user `sipprunner` (nologin); tree mode `700`, files `600` |
| Staging DB | MySQL `web_cms_runner` + `web_cms_runner@localhost` |
| CA bundle | `/opt/web-cms-runner/ca/full-bundle.pem` |
| Wrapper | `/opt/web-cms-runner/sipp-push.sh` (injects the CA bundle, reads the env file) |
| Secrets | `/opt/web-cms-runner/sipp-push.env` (mode `600`) |
| Cron | `/etc/cron.d/sipp-push` (`0 10,22` UTC = 06:00/18:00 WITA) |
| Log rotation | `/etc/logrotate.d/sipp-push` (daily, 14, compressed) |
| Log | `/opt/web-cms-runner/logs/sipp-push.log` |

The wrapper keeps the token out of the crontab and the process list: fill
`SIPP_PUSH_TOKEN` and `SIPP_API_KEY` in `sipp-push.env` and every later run
picks them up. It also passes the CA bundle, so the cron entry stays one line.

> [!IMPORTANT]
> As of 2026-10-15 the cron line is **enabled** and the runner's env file holds
> the token and the SIPP API key. The push still fails with `419 CSRF token
> mismatch` until the release that moves the two `/import` endpoints out of the
> `web` middleware group reaches production (commit `05c696df`, in 1.21.6) —
> the local fetch succeeds either way, so the log shows a fetch followed by a
> rejected push.

Redeploying the runner after a code change is a `tar` of `backend/` (excluding
`.env`, `storage/`, `bootstrap/cache`, `graphify-out`, `tests` optional), then
`chown -R sipprunner:sipprunner /opt/web-cms-runner` and
`php artisan migrate --force`.

> [!NOTE]
> The runner is not config-cached. If a redeploy ever adds
> `php artisan config:cache`, changing `.env` (including
> `OUTBOUND_ALLOWED_PRIVATE_HOSTS`) needs a matching `php artisan config:clear`
> — a stale cache silently keeps the old allowlist and every fetch stays
> blocked.


## One-time setup

After the origin-isolation release, set `CMS_API_URL` on both the production
backend and the office runner to `https://api.admin.pn-tanahgrogot.go.id`.
Generated instructions and an omitted `--target` use this setting, never the
public `APP_URL`. Existing explicit `--target` overrides remain supported; update
the runner's `SIPP_PUSH_TARGET` as well. Missing or invalid configured CMS targets
fail before a token is issued. Existing personal access tokens are not revoked
by browser-session cleanup. Do not copy tokens into a release package or logs.

1. **On the dashboard** (no terminal needed on the hosting):

   `/cms/dashboard/sipp-schedules` → card **"Sinkronisasi dari Jaringan Kantor"** →
   **"Terbitkan Token Push"**. The token is displayed once together with the
   ready-to-run command — copy it now.

   > Terminal alternative (when available): `php artisan sipp:push-token <NIP>`
   > from `web-cms/backend` on the production server.

2. **On the runner machine** — fill the runner's env file, then run once. The
   first run also stores the SIPP key in the runner's own settings, so later
   cron runs need no flags:

   ```bash
   # /opt/web-cms-runner/sipp-push.env
   SIPP_PUSH_TARGET=https://api.admin.pn-tanahgrogot.go.id
   SIPP_PUSH_TOKEN=<token-from-step-1>
   SIPP_API_KEY=<sipp_…>
   ```

   ```bash
   # /opt/web-cms-runner/backend/.env
   OUTBOUND_ALLOWED_PRIVATE_HOSTS=sipp.pn-tanahgrogot.go.id
   ```

   ```bash
   sudo -u sipprunner /opt/web-cms-runner/sipp-push.sh
   ```

   Running it by hand once before trusting cron surfaces a bad token, a
   blocked address or a TLS failure with the real error message.

## What one run does

1. Rolling-window schedule sync **locally** (`today … today+14d`) through the
   normal pipeline: SIPP JSON API first (when `sipp_api_key` is set), HTML
   scrape fallback.
2. Reads the staged rows for the successfully fetched dates and POSTs them to
   `POST /api/v1/admin/sipp-schedules/import`.
3. Statistics sync locally for the current month, then POSTs to
   `POST /api/v1/admin/case-statistics/import`.

Useful flags:

| Flag | Effect |
|---|---|
| `--sipp-api-key=sipp_…` | Store the SIPP key in the runner's settings (first run only; later runs reuse it) |
| `--month=10 --year=2026` | Statistics period to push (default: current month) |
| `--skip-schedules` | Push statistics only |
| `--skip-statistics` | Push schedules only |

Exit code is non-zero when the local fetch or the push fails; the error names
the endpoint and the response body (truncated).

## Switching the hosting off (push-runner mode)

Once the runner is feeding production, disable the in-app fetches so the
hosting stops trying (and stops logging failures):

**Pengaturan → Integrations →**
* **Sinkronisasi Jadwal SIPP dari Server Ini** → off
* **Sinkronisasi Statistik Perkara dari Server Ini** → off

With both off:

| Still works | Stopped |
|---|---|
| Push-import endpoints (the runner keeps feeding data) | `integrations:sync-sipp` (scheduled) |
| **Cek Jangkauan Hosting** ping | `sync:sipp-statistics` (scheduled) |
| Everything else in the CMS | Manual **Sinkronisasi** buttons (409 with an explanation) |

When the network path is fixed, switch both back on and retire the runner —
no code change needed.

## Scheduling it

Twice daily is enough — SIPP publishes hearings a day ahead. Point cron at the
wrapper rather than the command, so the CA bundle and the stored secrets apply
without repeating them:

```cron
0 10,22 * * * sipprunner /opt/web-cms-runner/sipp-push.sh >> /opt/web-cms-runner/logs/sipp-push.log 2>&1
```

> [!IMPORTANT]
> Those hours are **UTC**, not local. The deployed runner box (`192.168.5.14`)
> runs `Etc/UTC` while the office runs WITA (UTC+8), and Debian's cron build
> has no `CRON_TZ` support (`strings /usr/sbin/cron` finds none), so 10:00 and
> 22:00 UTC fire at 06:00 and 18:00 WITA. Adjust the hour field when moving the
> runner to a box with a different clock.

The wrapper reads `SIPP_PUSH_TARGET`, `SIPP_PUSH_TOKEN` and `SIPP_API_KEY` from
`/opt/web-cms-runner/sipp-push.env` (mode `600`). Keeping the token there rather
than in the crontab keeps it out of `crontab -l` and the process list.

Log growth is bounded by `/etc/logrotate.d/sipp-push` (daily, 14 rotations,
compressed, `su sipprunner`). Check it after a runner change with
`logrotate --debug /etc/logrotate.d/sipp-push`.

## Security notes

* The token is a Sanctum personal access token for an `admin_it` user; revoke
  it in the database (`personal_access_tokens`) if the machine is retired.
* Both import endpoints are `admin_it`-only and rate-limited like the rest of
  the admin API.
* Once the hosting can reach SIPP again, simply stop running this job — the
  normal in-app sync takes over with no code change. Verify with the
  **Cek Jangkauan Hosting** button on the SIPP schedules page.
