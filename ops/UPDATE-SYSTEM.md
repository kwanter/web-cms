# Web CMS cPanel Update System

## Ownership Decision (2026-08-12, D1)

**Updater V2 (`backend/app/Services/Updater/V2/`, ~11.8k LOC) is committed,
owned infrastructure.** V1 (legacy in-place install/rollback) is **retired** —
gated behind `UPDATER_LEGACY_ENABLED=false`/`UPDATER_V2_ENABLED=true` and
fails closed (see `ReleaseInstaller` / `RollbackManager` gates).

Maintenance rules:
- **No new parallel deployment paths.** Protocol-2 combined packages only.
- **No V1 re-enablement** without a written decision reversing D1.
- Any V2 change must keep the `FrontendOperationService` +
  `ReconcilePhase` + `NonceAuthority` test triads green (they exist).
- Do not grow V2 casually; the crash-recovery/journal machinery exists for
  cPanel rename windows, not for new features.

## Overview

The updater is designed for cPanel hosting. It installs GitHub Release packages from the admin dashboard without SSH/manual file replacement.

> **V2 two-phase cutover lifecycle & recovery:** see [UPDATER-V2-LIFECYCLE.md](UPDATER-V2-LIFECYCLE.md)
> for the full state diagram, operator gates, and the recovery runbook for the
> `cutover_recovery_required` state.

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
# APP_VERSION — leave unset; the updater reads the VERSION file shipped in
# the release package (single source of truth).
UPDATER_ENABLED=true
UPDATER_DRIVER=cpanel
UPDATER_GITHUB_REPO=kwanter/web-cms
UPDATER_GITHUB_TOKEN=
UPDATER_BASE_PATH=/home/CPANEL_USER/web-cms
UPDATER_BACKEND_PATH=/home/CPANEL_USER/web-cms/backend
# UPDATER_FRONTEND_PATH: split-domain frontend lives in the subdomain
# docroot, not under web-cms/. Source of truth: ops/DEPLOYMENT.md
# "Recommended cPanel domain layout" + ops/CPANEL_DEPLOYMENT.md §13b
# (public-html layout uses /home/CPANEL_USER/public_html/frontend).
UPDATER_FRONTEND_PATH=/home/CPANEL_USER/public_html/test.pn-tanahgrogot.go.id
UPDATER_STAGING_PATH=/home/CPANEL_USER/web-cms/backend/storage/app/updates/staging
UPDATER_BACKUP_PATH=/home/CPANEL_USER/web-cms/backend/storage/app/updates/backups
UPDATER_BACKUP_COMMAND="php artisan database:backup"
UPDATER_NODE_RESTART_COMMAND=
UPDATER_SMOKE_BASE_URL=https://your-domain.test
UPDATER_SMOKE_PATHS=/api/v1/health,/admin/login
```

For private repos, set `UPDATER_GITHUB_TOKEN` to a read-only GitHub token.

## Mandatory Runtime Requirements

These are release-blocking installation requirements, not optional.

### 1. Queue worker cron

Without a queue worker, updater/import jobs sit in the `jobs` table forever.
No Supervisor on cPanel — use cron fallback. All three queues must be listed:

```cron
* * * * * cd /home/CPANEL_USER/web-cms/backend && /usr/local/bin/php artisan queue:work --queue=default,updates,imports --stop-when-empty --tries=3 --timeout=900 >> /home/CPANEL_USER/logs/web-cms-queue.log 2>&1
```

Set `DB_QUEUE_RETRY_AFTER=1200` in `.env` — strictly greater than
`--timeout` to prevent premature re-release of a still-running job.

### 2. Cutover nonce-phrase handling

The Filament CutoverControl page issues a human-readable confirmation phrase
(`NODE UP CUTOVER <version> <frontend_build> <backend_checksum_short> <nonce>`)
that the `admin_it` operator must submit to authorize activate/cutover/rollback.

Mandatory handling rules:

- The phrase authorizes a destructive cutover — treat it like a one-time
  credential. Never store it in `.env`, git, chat logs, or support notes.
- Copy it exactly, including the `NODE UP` prefix; it is matched verbatim.
- Single-use: a consumed phrase cannot authorize a new operation. A rejected
  submission increments the nonce throttle and may invalidate the live
  challenge — request a fresh phrase rather than retrying.
- Resume of the *same* in-flight operation re-uses the already-consumed
  phrase; do not issue a new one for the same operation.

## Frontend on cPanel

Preferred: cPanel Node.js App supports Next.js standalone.

The package ships `frontend/server.js` from `.next/standalone`.

> **Upgrade note (A4):** `frontend/server.js` is a hand-rolled standalone
> bootstrap — it inlines the serialized `nextConfig` as a JSON literal and
> calls `next/dist/server/lib/start-server` directly. The call signature is
> version-locked to Next.js internals. On every Next.js **major** upgrade,
> verify `server.js` still matches the current `start-server` signature
> (build + smoke test the standalone artifact before release).

If cPanel does not provide a CLI restart command, leave:

```env
UPDATER_NODE_RESTART_COMMAND=
```

Then after install, the UI shows:

```text
Frontend restart required. Restart Node.js App dari cPanel.
```

If cPanel provides a restart command, set it to the documented form (fixed
argv + your absolute app-root):

```env
UPDATER_NODE_RESTART_COMMAND="cloudlinux-selector restart --json --interpreter nodejs --app-root /home/CPANEL_USER/public_html/test.pn-tanahgrogot.go.id"
```

Only this exact command shape is whitelisted (`cloudlinux-selector restart
--json --interpreter nodejs --app-root <absolute-path>`); it is executed as
argv, never through a shell. Any other value is rejected — leave the env
blank and restart the Node.js App from the cPanel UI instead.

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
- Ed25519 release signature required — empty `UPDATER_RELEASE_SIGNING_PUBLIC_KEY` fails closed while enabled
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

## Recovery Runner (bootstrap-v1.php)

The standalone plain-PHP bootstrap runner recovers a backend that is too
broken to run the in-app updater (e.g. a cutover interrupted between
renames).

- **Source location (in repo and in every release artifact):**
  `backend/recovery/bootstrap-v1.php`
  (moved 2026-08-14 from `backend/bootstrap-runner/`).
- **Upload target (layout-derived, `LayoutMap::runnerPath()`, not
  env-configurable):**
  - split-domain: `backend/public/bootstrap-v1.php`
  - public-html: `public_html/bootstrap-v1.php`
- The operator uploads the runner to that URL path, seeds the token digest
  in the control root, POSTs the package, and the runner self-deletes after
  a successful install.

Known limitation (split-domain layout only): the upload target sits inside
the swapped `backend/` tree, so a swap that goes wrong mid-flight can take
the deployed runner with it. Recovery in that state means re-uploading the
runner from the release artifact (`backend/recovery/bootstrap-v1.php`) via
File Manager — the source is now outside the web tree and never inside
`public/`. Moving the deploy target itself out of the document root is not
possible without a sealed-subsystem change (the runner is HTTPS-POST-driven
and must stay web-addressable); it is tracked as input to the V1 retirement
drill below.

## Appendix A — V1 Retirement Drill (gate for B3)

B3 (deletion of the legacy V1 surface) is **blocked until this drill passes
and is signed off**. Defaults are already flipped (B2:
`UPDATER_LEGACY_ENABLED=false`, `UPDATER_V2_ENABLED=true`); the drill proves
V2-only operation end-to-end before code deletion.

### Prerequisites

- A disposable environment that mirrors production layout: a staging cPanel
  account, or a local equivalent (docker with a `public_html`-style tree,
  PHP 8.3, MySQL 8 or SQLite, Node 20+ running `frontend/server.js`).
- A **sample signed release** artifact: run
  `bash ops/scripts/cpanel-package.sh 0.0.1-drill --layout split-domain`
  plus `.sha256` and a valid `.sig` (Ed25519 keypair generated per
  `config/updater.php` header) — published as a draft GitHub release or
  served from a local file target the staging updater can reach.
- Production-shaped `.env` on the drill host (from
  `ops/cpanel.env.template`), including
  `UPDATER_RELEASE_SIGNING_PUBLIC_KEY` and the queue-worker cron.

### Steps

1. Fresh install of the current release on the drill host; verify
   `GET /api/v1/health` returns 200 and `/admin/login` loads.
2. Confirm V2-only defaults are in effect: `UPDATER_LEGACY_ENABLED`
   unset/false, `UPDATER_V2_ENABLED` unset/true. Legacy install/rollback
   endpoints must fail closed ("Legacy in-place … is retired").
3. Run a full V2 cutover to the sample signed release via the Filament
   `CutoverControl` page (`/admin/cutover/*`, admin_it role, nonce-phrase
   handling per "Mandatory Runtime Requirements").
4. After cutover: health 200, homepage renders real content, one post
   detail page renders, a media URL resolves, `/admin/login` loads.
5. Run the V2 **rollback** path on the same operation (same in-flight
   operation re-uses its consumed phrase; otherwise request fresh).
6. After rollback: re-verify all smoke checks from step 4.
7. Repeat steps 3–4 once more (a second forward cutover) to prove the
   first rollback left the tree consistent.

### Pass criteria

- All smoke checks green after cutover AND after rollback AND after the
  second cutover.
- No manual filesystem repair was required at any point.
- `SystemUpdate` journal rows for the operations show terminal statuses
  (completed / rolled-back), no `cutover_recovery_required` left over.
- Sign-off recorded (date, host, artifact version) in this file's
  changelog or the ops log.

### If the drill fails

- Do NOT delete V1 surface (B3 stays blocked).
- Flip production-safe posture back per plan:
  `UPDATER_LEGACY_ENABLED=true`, `UPDATER_V2_ENABLED=false` on affected
  hosts only; defaults in `config/updater.php` stay flipped unless the
  failure is a default interaction.
- File the failure against the V2 phase that broke
  (`backend/app/Services/Updater/V2/Phases/`), fix, re-run the drill from
  step 1.
- B3 unblocks only on a fully green re-run.
