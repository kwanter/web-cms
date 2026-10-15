# SIPP Push Sync (office LAN → production)

## Why this exists

The production hosting cannot open a TCP connection to the SIPP web
(`sipp.pn-tanahgrogot.go.id` → `38.210.84.2:443` is refused from the hosting's
network, while office LAN and GSM both reach it). Until the network path is
fixed, schedules and statistics are fetched **from a machine inside the office
LAN** and pushed to production over HTTPS.

Nothing else changes: the push import applies exactly the same reconciliation
as a local sync (upsert, `last_seen_at` bump, deactivate rows a confident fetch
no longer returns, `IntegrationRun` record, public-cache invalidation).

## The runner machine

Nothing is uploaded to the hosting. Pick a machine **inside the office LAN**
that:

* reaches `sipp.pn-tanahgrogot.go.id` / `192.168.5.11` (office network), and
* has outbound internet to `api.pn-tanahgrogot.go.id`, and
* runs **PHP 8.3+ CLI** with `pdo_sqlite`, `curl`, `mbstring`, `openssl`, `json`.

Good choices: an always-on office PC, a mini PC, or a VM/NAS in the LAN. The
SIPP server itself only works if PHP 8.3 is installed alongside its PHP 5.6
(CI3) stack. MikroTik or similar routers cannot run it.

```bash
# 1. Unpack the release (only backend/ is needed)
unzip web-cms-1.21.x.zip -d /opt/web-cms-runner

# 2. Minimal .env
cd /opt/web-cms-runner/backend
cp ../ops/cpanel.env.template .env     # set APP_KEY + DB_CONNECTION=sqlite
php artisan key:generate

# 3. Staging database (SQLite — the runner only stages rows before pushing)
touch database/database.sqlite
php artisan migrate --force
```

## One-time setup

1. **On the dashboard** (no terminal needed on the hosting):

   `/cms/dashboard/sipp-schedules` → card **"Sinkronisasi dari Jaringan Kantor"** →
   **"Terbitkan Token Push"**. The token is displayed once together with the
   ready-to-run command — copy it now.

   > Terminal alternative (when available): `php artisan sipp:push-token <NIP>`
   > from `web-cms/backend` on the production server.

2. **On the runner machine** — first run also stores the SIPP key locally, so
   later cron runs need no flags:

   ```bash
   php artisan sipp:push \
     --target=https://api.pn-tanahgrogot.go.id \
     --token=<token-from-step-1> \
     --sipp-api-key=<sipp_…>
   ```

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

Add a cron on the office-LAN machine (twice daily is enough — SIPP publishes
hearings a day ahead):

```cron
0 6,18 * * * cd /path/to/web-cms/backend && php artisan sipp:push \
  --target=https://api.pn-tanahgrogot.go.id --token=<token> >> storage/logs/sipp-push.log 2>&1
```

## Security notes

* The token is a Sanctum personal access token for an `admin_it` user; revoke
  it in the database (`personal_access_tokens`) if the machine is retired.
* Both import endpoints are `admin_it`-only and rate-limited like the rest of
  the admin API.
* Once the hosting can reach SIPP again, simply stop running this job — the
  normal in-app sync takes over with no code change. Verify with the
  **Cek Jangkauan Hosting** button on the SIPP schedules page.
