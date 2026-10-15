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

## One-time setup

1. **On the dashboard** (no terminal needed on the hosting):

   `/cms/dashboard/sipp-schedules` → card **"Sinkronisasi dari Jaringan Kantor"** →
   **"Terbitkan Token Push"**. The token is displayed once together with the
   ready-to-run command — copy it now.

   > Terminal alternative (when available): `php artisan sipp:push-token <NIP>`
   > from `web-cms/backend` on the production server.

2. On the **office-LAN machine** (needs this repo + PHP; the LAN can reach SIPP):

   ```bash
   cd web-cms/backend
   php artisan sipp:push \
     --target=https://api.pn-tanahgrogot.go.id \
     --token=<token-from-step-1>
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
| `--month=10 --year=2026` | Statistics period to push (default: current month) |
| `--skip-schedules` | Push statistics only |
| `--skip-statistics` | Push schedules only |

Exit code is non-zero when the local fetch or the push fails; the error names
the endpoint and the response body (truncated).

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
