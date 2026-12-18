# SIPP Push Sync (office LAN → production)

## Why this exists

The production hosting cannot open a TCP connection to the SIPP web, and on the
office network `sipp.pn-tanahgrogot.go.id` resolves to SIPP's **LAN** address
(`192.168.5.11`) — its public address (`38.210.84.2:443`) is unreachable from
both the hosting and the LAN machines tested on 2026-10-15. Until the network
path is fixed, schedules and statistics are fetched **from a machine inside the
office LAN** and pushed to production over HTTPS.

Schedule imports reconcile validated date snapshots and retain the legacy
`rows_deactivated` counter name for permanent deletions. Statistics imports
replace the selected period with an API snapshot keyed by SIPP classification
ID. Both flows record an `IntegrationRun` and invalidate public caches.

Successful statistics imports advance an older `active_case_period` to the
imported `YYYY-MM` in the snapshot transaction. Historical backfills never
move that setting backward, and rejected imports leave it unchanged.
The homepage month/year selectors default to the current Asia/Makassar period,
not this setting. They use only matching-period figures, fetch the current
period when SSR contains older data, and show an explicit no-data state when
that period has no rows. A visitor's manual historical selection is preserved
while the page remains open; a fresh page load returns to the current period.

## The runner machine

Nothing is uploaded to the hosting. Pick a machine **inside the office LAN**
that:

* resolves `sipp.pn-tanahgrogot.go.id` to the LAN address and reaches it on
  port 443, and
* has outbound internet to `admin-api.pn-tanahgrogot.go.id`, and
* runs **PHP 8.3+ CLI** with `curl`, `mbstring`, `openssl`, `json`, plus a PDO
  driver for its staging database (`pdo_mysql` or `pdo_sqlite`),
* runs the backend's **production Composer dependency set**
  (`composer install --no-dev --optimize-autoloader`) — the command boots the
  whole Laravel application, so PHP extensions alone are not enough, and
* holds **no production database connection**: it stages rows in its own local
  database and pushes them over HTTPS.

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

The runner only stages rows before pushing, so any PDO driver works. The
database must be **the runner's own local database** — never a production
connection. Prefer SQLite when the PHP build has `pdo_sqlite`:

```bash
touch database/database.sqlite   # DB_CONNECTION=sqlite
```

Where it does not (the PN Tanahgrogot production server runs PHP 8.4 with only
`pdo_mysql`), create a dedicated MySQL database and user instead:

```bash
CREATE DATABASE web_cms_runner CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'web_cms_runner'@'localhost' IDENTIFIED BY '<generated>';
GRANT ALL PRIVILEGES ON web_cms_runner.* TO 'web_cms_runner'@'localhost';
```

Create that database and user on the runner host only, with credentials that
exist nowhere else. A runner configured with production database credentials
would reconcile the production database directly — bypassing the import
endpoint, the production-side synchronization lock, and the operator review
step.

> [!IMPORTANT]
> Initialize the schema with `php artisan migrate --force` **only after**
> confirming which database the runner is connected to, and only against a new
> empty runner database. Read the `DB_*` values in the runner's `.env` and
> confirm them with `php artisan migrate:status`, which connects to the
> configured database. Never start a migration run against the production
> hosting database.
>
> Do **not** fall back to a blanket `php artisan migrate --force` on an
> **existing** runner database. The backend migration set contains
> `2026_10_22_000001_enforce_sipp_schedule_case_date_unique`, which refuses to
> run while duplicate case/date keys exist and never deletes rows itself; a
> runner staging database that still holds duplicates fails that migration.
> The index is a production-side, operator-approved operation and is not
> required for the runner to stage and push rows — the import endpoint
> re-validates every payload row.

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
| Monthly sweep | `/opt/web-cms-runner/sipp-sweep.sh` (source: `ops/scripts/sipp-sweep.sh`) |
| Sweep cron | `/etc/cron.d/sipp-sweep` (`0 17` UTC daily; the script no-ops unless WITA is the 1st) |
| Sweep log | `/opt/web-cms-runner/logs/sipp-sweep.log` (logrotate: monthly, 6) |

### Party capacities on schedule cards and details

The HTML detail fetcher preserves every recognized, non-empty source group
as `Label:\nNames` in `parties_summary`: Terdakwa, Penggugat, Tergugat,
Turut Tergugat, Pemohon, Termohon, Pelawan, Terlawan, Turut Terlawan,
Pihak and Para Pihak. Names retain their source line breaks. Both schedule
cards and their detail dialogs already render this plain-text format;
no database migration or frontend contract change is needed.

Do not infer a capacity from a case number, name order, or a generic `Pihak`
label, and empty source groups stay unpublished. Measured against live SIPP
detail pages on 2026-11-04:

* criminal (`232/Pid.B/2026/PN Tgt`) publishes a real `Terdakwa` row, which is
  now stored as `Terdakwa:\n<names>` instead of a bare name;
* civil (`24/Pdt.G/2026/PN Tgt`) publishes a single `Pihak` row holding one
  flat, numbered list of every party. SIPP does not segment that list into
  Penggugat / Tergugat / Turut Tergugat, so those capacities must not be
  derived from it — the row is stored as published, under `Pihak`.

Per-role keys therefore appear only when SIPP itself publishes them (observed
for `Terdakwa`; supported for the other labels above if a court ever emits
them). A civil card showing `Pihak:` is correct source-faithful output, not a
bug to "fix" by guessing.

After an approved runner deployment, regular HTML sync rebuilds summaries
for today through +14 days, including rows already stored without labels:
the fetcher receives fresh listing rows, not the existing database summary.
For older mirrored dates still available on SIPP, dry-run each target date
with `sipp-push.sh --date=YYYY-MM-DD --skip-statistics` before separately
approving the corresponding `--apply` run. Applying reconciles the entire
date, including deleting rows absent from the source; it is not a text-only
update. No historical backfill or production deployment is implied by the
local code change.

The detail budget (`SIPP_PARTY_DETAILS_MAX_PER_RUN`, default 250) is shared
across all dates in a rolling sync and resets for the next sync operation.
Each hearing may need two HTTP requests, with a one-second delay between
hearings by default. Relative detail redirects are resolved against the
request URL and must remain on the provider origin. If the extra listing
request cannot establish a session, valid schedule rows still reconcile;
the result includes a warning and leaves party names unavailable.

### Monthly para pihak sweep

`sipp:push` only syncs today → +14 days, so a hearing date keeps whatever it
had once it leaves that window — including an empty `para pihak` block, because
parties only exist on SIPP's per-hearing detail page. `sipp-sweep.sh` closes
that gap: on the 1st (WITA) it re-pushes every mirrored date of the month that
just ended, which fills the parties for them.

Two guards make it safe to leave alone:

* it reads the date list from the runner's own mirror (`sipp_schedules`), not
  from the calendar, so it never knocks on SIPP for a day with no hearings;
* it skips dates older than `SWEEP_MAX_AGE_DAYS` (default 15). SIPP stops
  serving old listings — measured 2026-11-03: 15 days back still validated,
  19 days back came back `unrecognized` — so a hard failure there would be
  noise, not a bug.

Manual use:

```bash
sudo -u sipprunner /opt/web-cms-runner/sipp-sweep.sh --force --dry-run   # validate only
sudo -u sipprunner /opt/web-cms-runner/sipp-sweep.sh --force             # push for real
```

The wrapper keeps the token out of the crontab: fill `SIPP_PUSH_TOKEN` and
`SIPP_API_KEY` in `sipp-push.env` and every later run picks them up. It also
passes the CA bundle, so the cron entry stays one line. The token itself is
still handed to the command as a `--token` option, so it is visible in the
process list while the command runs — see the token warning below.

> [!IMPORTANT]
> **Status 2026-10-30: pushes are rejected with `401 Unauthenticated` because
> the push token expired.** The `419 CSRF mismatch` blocker is gone — the
> stateless `/import` routes are live on production and pushes succeeded from
> 2026-10-25 22:00 UTC through 2026-10-29 10:00 UTC.
>
> `sanctum.expiration` is `SANCTUM_EXPIRATION=20160` (14 days, see
> `ops/cpanel.env.template`), and `sipp:push-token` calls `createToken()`
> without a per-token `expires_at`, so **every push token dies 14 days after it
> is issued**. Sanctum's guard rejects it in `isValidAccessToken()` before any
> ability or role check runs, so the log shows a successful local fetch
> followed by `Produksi menolak payload (401): {"message":"Unauthenticated."}`
> — and the same 401 comes back from a plain `GET /api/v1/admin/sipp-schedules`,
> which is how to tell an auth failure from a payload failure.
>
> Observed on the deployed runner: token issued 2026-10-15 ≈22:00 WITA
> (14:00 UTC) → expired 2026-10-29 14:00 UTC → the 22:00 UTC cron run failed
> while the 10:00 UTC run that day still passed. The token string itself was
> intact (`webcms_` + 40 random + 8 crc32b, checksum verified), so a 401 here
> never means corruption or a truncated paste.
>
> Recovery — reissue on production, then run once by hand:
>
> 1. `/cms/dashboard/sipp-schedules` → **Terbitkan Token Push**, or
>    `php artisan sipp:push-token <NIP>` on the production backend.
> 2. Replace `SIPP_PUSH_TOKEN` in `/opt/web-cms-runner/sipp-push.env`
>    (keep mode `600`, owner `sipprunner`) and leave the target, SIPP key and
>    CA bundle untouched.
> 3. `sudo -u sipprunner /opt/web-cms-runner/sipp-push.sh` and confirm the log
>    line `Jadwal: N baris ... dikirim ke https://admin-api.pn-tanahgrogot.go.id.`
>
> **Store the token without its `id|` prefix.** `sipp-push.env` is *sourced* by
> `sipp-push.sh`, not parsed, so `SIPP_PUSH_TOKEN=3|webcms_…` reads the tail as
> a command and the wrapper dies with `webcms_…: command not found` (exit 127) —
> observed on the deployed runner on 2026-10-30. Sanctum hashes the whole string
> when no `|` is present, so the bare plaintext (55 chars, `webcms_` + 40 + 8)
> authenticates fine. Quoting the value also works for the shell, but the two
> PHP helpers in the runner directory parse the file with a plain `trim()`, so
> the bare form is the only one all three readers understand. A manual run
> prints to stdout; only cron appends to `sipp-push.log`.
>
> This used to recur on a 14-day cycle. `sipp:push-token` and the dashboard
> button now issue the token with the `sipp:push:long-lived` ability
> (`App\Support\SippPushToken`), and `AppServiceProvider` exempts exactly that
> ability from `sanctum.expiration` — so a reissued token no longer dies. The
> exemption is not a blank cheque: the token still fails once the account is
> deactivated or loses `admin_it`, and an explicit per-token `expires_at` is
> still honoured. Ordinary browser tokens keep expiring on schedule.
>
> A token issued **before** this release carries plain `*` abilities and still
> expires on its original 14-day schedule, so reissue once after deploying the
> release that adds the ability. Verify a runner token is the long-lived kind:
>
> ```sql
> SELECT id, name, abilities, created_at FROM personal_access_tokens
> WHERE name = 'office-sync' ORDER BY id DESC LIMIT 3;
> ```
>
> **Verified on production 2026-10-30**, both halves independently. Issuance:
> token id 3 carries `["sipp:push:long-lived"]`. Enforcement: with that row's
> `created_at` moved back 20 days — past the 14-day window — the runner's
> read-only `GET /api/v1/admin/sipp-schedules` still answered `200`, while the
> expired pre-patch token (plain `*` abilities) answered `401`. So the exemption
> is live and it is scoped, not a global expiry switch. A push run immediately
> after the reissue was accepted: `66 baris untuk 15 tanggal` and
> `35 baris periode 2026-10`.

Redeploying the runner after a code change is a `tar` of `backend/` (excluding
`.env`, `storage/`, `bootstrap/cache`, `graphify-out`, `tests` optional), then
`chown -R sipprunner:sipprunner /opt/web-cms-runner`. Keep the existing
`.env`, env file, CA bundle and `sipp-push.sh` wrapper exactly as they are —
they hold the secrets and the private-host allowlist. Check what the new tree
still owes the runner database with `php artisan migrate:status`; do **not**
fall back to a blanket `php artisan migrate --force` (see the staging
database warning above).

> [!NOTE]
> The runner is not config-cached. If a redeploy ever adds
> `php artisan config:cache`, changing `.env` (including
> `OUTBOUND_ALLOWED_PRIVATE_HOSTS`) needs a matching `php artisan config:clear`
> — a stale cache silently keeps the old allowlist and every fetch stays
> blocked.

## One-time setup

After the origin-isolation release, set `CMS_API_URL` on both the production
backend and the office runner to `https://admin-api.pn-tanahgrogot.go.id`.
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

   > [!IMPORTANT]
   > A leaked push token must be revoked and reissued, never reused. Revoke the
   > `office-sync` row in `personal_access_tokens`, issue a fresh token, then
   > update `SIPP_PUSH_TOKEN` in the runner env file. See
   > `ops/SECURITY-ROTATION-2026-11-20.md`.

2. **On the runner machine** — fill the runner's env file, then run once. The
   first run also stores the SIPP key in the runner's own settings, so later
   cron runs need no flags:

   ```bash
   # /opt/web-cms-runner/sipp-push.env
   SIPP_PUSH_TARGET=https://admin-api.pn-tanahgrogot.go.id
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

Without `--date` the command runs the rolling path:

1. Rolling-window schedule sync **locally** (`today … today+14d`) through the
   normal pipeline: SIPP JSON API first (when `sipp_api_key` is set), HTML
   scrape fallback.
2. Reads the staged rows for the successfully fetched dates and POSTs them to
   `POST /api/v1/admin/sipp-schedules/import`.
3. Fetch the current month's statistics using `sipp_statistics_url` (default:
   `https://sipp.pn-tanahgrogot.go.id/api_statistik_perkara`). The runner
   validates the unfiltered period, source IDs and published `sisa` total,
   then sends published rows to `POST /api/v1/admin/case-statistics/import`
   using `snapshot: sipp-statistics-snapshot/v1`. Suppressed rows are omitted;
   there is no HTML fallback because it loses source IDs and suppression.
   An approved ID manifest in `config/sipp_statistics.php` (33 published IDs,
   suppressed ID 118, taken from the source on 2026-10-30) must match the
   snapshot exactly: a missing classification — including one whose `sisa` is
   zero — or a changed suppression status aborts the sync before any write.
   The receiver enforces the same manifest and rejects suppressed IDs and
   mismatched `total_sisa`, so an incomplete or filtered payload can never
   replace a period. Updating the manifest requires review and a coordinated
   runner + production deploy.
   The runner also asks `GET /api/v1/admin/case-statistics/import-capabilities`
   first and refuses to post to a receiver that does not advertise
   `sipp-statistics-snapshot/v1`; after posting it requires the matching
   acknowledgment before reporting success.

   The import permanently replaces **all** statistics for that period,
   including manually entered rows. Verify production and runner backups and
   obtain operator approval before deployment, migration, or replacement.
   Coordinate the cutover in this order:

   1. Pause the runner cron so old and new components cannot race the cutover.
   2. Deploy the new production backend and apply the approved migration
      `2026_10_30_000001_add_sipp_classification_id_to_case_statistics_table`.
      Old runner payloads are rejected by the new endpoint.
   3. Deploy the matching runner and apply **only that migration** to its
      confirmed staging database; do not run blanket migrations there.
   4. After separate operator approval for the production write, run the
      statistics push, compare source IDs and values, then restore cron.
      A timeout is not proof that production did not commit: inspect before
      retrying.

With `--date=YYYY-MM-DD` the command runs the date-scoped path instead — one
hearing date, no statistics, and no production write unless `--apply` is
given. See [Reconciling one date](#reconciling-one-date-date-scoped-push).

Useful flags:

| Flag | Effect |
|---|---|
| `--sipp-api-key=sipp_…` | Store the SIPP key in the runner's settings (first run only; later runs reuse it) |
| `--month=10 --year=2026` | Statistics period to push (default: current month) |
| `--skip-schedules` | Push statistics only |
| `--skip-statistics` | Push schedules only |
| `--date=2026-10-15` | Reconcile exactly one hearing date; dry run unless `--apply` is given |
| `--apply` | Push the validated single-date snapshot; requires `--date`, refuses `--skip-schedules` |

Exit code is non-zero when the local fetch or the push fails; the error names
the endpoint and the response body (truncated).

## Reconciling one date (date-scoped push)

`--date=YYYY-MM-DD` reconciles **one** hearing date instead of the rolling
window. It is the repair path for duplicate SIPP case/date keys on dates the
rolling window no longer covers, and it is the only push path that can be
rehearsed without touching production.

| Aspect | Rolling (no `--date`) | Date-scoped (`--date`) |
|---|---|---|
| Dates fetched | today … today+14d | exactly the requested date |
| Statistics pushed | yes | never |
| Production write | yes, after a successful local sync | only with `--apply` |
| Import payload | `operation: rolling_window_push` | `operation: single_date_push` |

### Safety rules

- **Dry run by default.** Without `--apply` the command never calls the
  production import endpoint. It reports the requested date and the validated
  row count it fetched.
- **`--apply` requires `--date`.** `--apply` without `--date` fails before any
  fetch, so it can never fall back to the rolling window.
- **One date per invocation.** There is no batch mode: every date is a
  separate production write with its own review and approval.
- **`--apply` re-fetches.** The apply run performs its own fetch, so the dry
  run is a rehearsal, not a frozen payload. There is no interactive pause
  after the apply fetch: approval to invoke `--apply` authorizes that fresh
  validated snapshot. Compare counts afterwards; if an exact pre-reviewed
  payload is required, stop and arrange a separate workflow.
- **The write is a permanent deletion.** Production rows that exist for that
  date but are absent from the validated snapshot are **deleted, not
  deactivated**. `is_active` is not a safety net — `SippSchedule` has no soft
  deletes.
- **No rollback.** The command has no undo. Recovery is a restore from a
  verified database backup (see `ops/BACKUP-RESTORE.md`).
- **Backup and approval come first.** Take a real, verified backup of the
  production database and obtain explicit operator approval for that date
  before running `--apply`.

### Prepare the office PC runner

The date-scoped push runs on the office PC, where SIPP is reachable. It never
runs on the hosting.

1. **PHP 8.3+ CLI.** `backend/composer.json` requires `php: ^8.3` (Composer
   platform `8.3.30`). Confirm with `php -v`.
2. **The production dependency set.** The runner needs the real backend
   packages, not only PHP extensions:
   `composer install --no-dev --optimize-autoloader` inside `backend/`. The
   `web-cms/updater` path repository must exist at `../packages/updater`
   relative to `backend/`, or Composer cannot resolve it. Besides the usual
   Laravel extensions (`ctype`, `fileinfo`, `filter`, `hash`, `json`,
   `mbstring`, `openssl`, `session`, `tokenizer`), the set includes `curl`,
   `intl` (Filament) and the DOM/XML extensions the HTML sanitizer needs.
   Composer names any missing extension during the install; add a PDO driver
   (`pdo_sqlite` or `pdo_mysql`) for the runner's own database as well.
3. **A dedicated runner database — never a production connection.** The runner
   stages rows in its own local database and reaches production only over
   HTTPS through the import endpoint. Point `DB_CONNECTION` / `DB_DATABASE` at
   the runner's local database only.
4. **A new empty local database: migrate only after confirming the target.**
   Create the empty database, point the runner's `.env` at it, then confirm the
   resolved connection (`php artisan migrate:status` connects to the
   configured database) before running `php artisan migrate --force`. Never
   initialize a migration run against the production hosting database.
5. **Preserve the existing secrets and configuration.** Keep the runner's
   `.env` (`OUTBOUND_ALLOWED_PRIVATE_HOSTS`), the CA bundle, the SIPP API key
   and the Sanctum push token exactly as they are. Rebuilding the tree is not
   a reason to issue a new token or drop the key.

### Run the dry run

Keep the token in the protected local env file and refer to it by variable
name. Never paste the literal token into a command, a ticket, a chat message
or a log.

```bash
# /opt/web-cms-runner/sipp-push.env  (mode 600, runner user only)
SIPP_PUSH_TARGET=https://admin-api.pn-tanahgrogot.go.id
SIPP_PUSH_TOKEN=<token>
SIPP_API_KEY=<sipp_…>
```

```bash
set -a; . /opt/web-cms-runner/sipp-push.env; set +a
cd /opt/web-cms-runner/backend
php artisan sipp:push \
  --target="$SIPP_PUSH_TARGET" \
  --token="$SIPP_PUSH_TOKEN" \
  --date=2026-10-15
```

Expected output:

```text
Fetching SIPP snapshot for 2026-10-15 from the office network...
Validated snapshot: 2026-10-15, 12 rows. Target: https://admin-api.pn-tanahgrogot.go.id
Dry run: production unchanged; local staging may have changed. Use --apply only after operator approval.
```

Production is unchanged by this run. The runner's own staging database may
have changed: the local fetch prunes staging rows for that date.

> [!WARNING]
> `--token` is a command-line option, so the token value is in the runner's
> process list (`ps`) for as long as the command runs. Writing
> `"$SIPP_PUSH_TOKEN"` keeps the literal out of the shell history and out of
> the crontab, but it does **not** remove the token from the process list.
> Therefore: keep the runner host trusted, keep the env file at mode `600`,
> never enable shell tracing (`set -x`) around the command, and never log the
> command line. Rotate the token when the runner is retired.

### Run the apply

Only after the backup is verified and the date is approved:

```bash
set -a; . /opt/web-cms-runner/sipp-push.env; set +a
cd /opt/web-cms-runner/backend
php artisan sipp:push \
  --target="$SIPP_PUSH_TARGET" \
  --token="$SIPP_PUSH_TOKEN" \
  --date=2026-10-15 \
  --apply
```

Expected output:

```text
Fetching SIPP snapshot for 2026-10-15 from the office network...
Validated snapshot: 2026-10-15, 12 rows. Target: https://admin-api.pn-tanahgrogot.go.id
Applying snapshot for 2026-10-15: missing production rows for this date will be permanently deleted.
Date 2026-10-15: 12 validated rows pushed to https://admin-api.pn-tanahgrogot.go.id
```

### What the command refuses

The following source and flag refusals make **no production import request**
and exit non-zero.

| Situation | Result |
|---|---|
| `--apply` without `--date` | fails before any fetch |
| `--date` combined with `--skip-schedules` | fails before any fetch |
| Malformed date (`15-10-2026`, `2026-13-01`, `2026-02-30`) | fails before any fetch |
| Another SIPP sync holds the lock | `Sinkronisasi SIPP sedang berjalan.` |
| Fetch failed or the snapshot is incomplete | `Snapshot gagal atau tidak lengkap.` |
| Conflicting duplicate source rows for one case/date | snapshot rejected as not usable |
| Complete but empty snapshot | `Snapshot kosong memerlukan keputusan operator.` |

If production rejects the payload (4xx/5xx), the import request **has already
been sent**. The command exits non-zero and prints the status with a truncated
response body. Inspect the production run and data before retrying; a network
error or failed response is not proof that no production write committed.

An empty snapshot stops on purpose: applying it would delete every production
schedule for that date. Clearing a date deliberately is out of scope and needs
its own operator decision.

### After every apply

1. **Re-check the date for duplicates** (read-only) in the production
   phpMyAdmin:

   ```sql
   SELECT hearing_date,
          LOWER(TRIM(case_number)) AS case_key,
          COUNT(*) AS row_count
   FROM sipp_schedules
   WHERE hearing_date = '2026-10-15'
   GROUP BY hearing_date, LOWER(TRIM(case_number))
   HAVING COUNT(*) > 1;
   ```

   An empty result means no duplicate case/date key remains for that date.
2. **Re-run the whole-table duplicate and invalid-key SELECT reports** in
   phpMyAdmin. If Terminal is available, the equivalent application report is
   `php artisan sipp:schedule-duplicates`; it exits non-zero while duplicate
   or invalid keys remain. Do not mistake a clean single-date query for a
   clean whole-table report.
3. **Read the production counters** (read-only) in the production phpMyAdmin:

   ```sql
   SELECT id, status, items_synced, finished_at, meta_json
   FROM integration_runs
   WHERE integration_name = 'sipp'
   ORDER BY id DESC
   LIMIT 5;
   ```

   `meta_json.rows_upserted` and `meta_json.rows_deactivated` hold the
   counters of the import run; `rows_deactivated` counts permanent deletions.
4. **Confirm the schedule itself** in the admin schedule list for that date.

### What the output proves — and what it does not

- The command reports the requested date and the number of validated rows it
  sent. It does **not** print a production diff.
- The production side records `rows_upserted` and `rows_deactivated` on the
  import's `integration_runs` row.
- Neither number proves that production now matches the source. The duplicate
  re-check and the admin schedule list are the verification.
- There is **no rollback**. If an apply deleted rows that should have stayed,
  restore the verified backup — see `ops/BACKUP-RESTORE.md`.

### The rolling window stays live

Omitting `--date` keeps the scheduled rolling push unchanged (today … today+14d
plus statistics). That path is still live, so **keep `--date` in every command
you run by hand**, including the dry run — an accidental omission turns a
rehearsal into a full rolling push plus statistics push.

### Known limitation: rolling post-lock race

Rolling mode re-reads the local staging table after the synchronization lock
has been released. Another writer can change those rows between the fetch and
the read, so that rolling payload can differ from the fetched snapshot. This
pre-existing limitation remains unchanged. Date-scoped mode instead uses the
captured validated source rows and does not re-read staging for its payload.
Keep scheduled rolling pushes and manual date repairs apart.

### The unique index stays deferred

Do not apply `2026_10_22_000001_enforce_sipp_schedule_case_date_unique` until
the read-only report is clean for the **whole** table (no duplicate case/date
keys, no invalid legacy keys) and the operator has approved it as a separate
operation. That migration refuses to choose a survivor and never deletes
rows by itself.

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
`/opt/web-cms-runner/sipp-push.env` (mode `600`). Keeping the token there
rather than in the crontab keeps it out of `crontab -l`; it is still handed to
the command as a `--token` option, so it stays visible in the process list
while the command runs.

Log growth is bounded by `/etc/logrotate.d/sipp-push` (daily, 14 rotations,
compressed, `su sipprunner`). Check it after a runner change with
`logrotate --debug /etc/logrotate.d/sipp-push`.

## Security notes

* The token is a Sanctum personal access token for an `admin_it` user; revoke
  it in the database (`personal_access_tokens`) if the machine is retired.
* The token reaches the command through `--token`, so it is readable from the
  process list on the runner host for the duration of every run. Treat the
  runner host as a trusted host, keep the env file at mode `600`, and never
  log the command line or enable shell tracing around the push.
* Both import endpoints are `admin_it`-only and rate-limited like the rest of
  the admin API.
* Once the hosting can reach SIPP again, simply stop running this job — the
  normal in-app sync takes over with no code change. Verify with the
  **Cek Jangkauan Hosting** button on the SIPP schedules page.
