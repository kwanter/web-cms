# GitHub Package Update System Implementation Plan

> For Hermes: implement only after user approval. Use subagent-driven-development for execution, with security review before merge.

Goal: Build an in-app update system so admin_it users can check, download, verify, install, and rollback releases published from GitHub without manual server file updates.

Architecture: GitHub Actions builds signed release artifacts for backend and frontend. Laravel backend owns the updater: checks GitHub Releases, downloads artifact bundle, verifies checksum/signature, creates DB/file backup, extracts into a release directory, runs deploy hooks, swaps current symlink, restarts services, runs smoke checks, records status. Filament/admin UI exposes check/update/rollback, but execution runs as queued jobs/Artisan commands with locks.

Tech Stack: Laravel 12, Filament 4, GitHub Releases, GitHub Actions, tar.gz artifacts, SHA256 + optional minisign/cosign signature, MySQL, filesystem release dirs, Supervisor/systemd.

---

## Scope

Functional:
- Admin can see current installed version.
- Admin can check latest GitHub release.
- Admin can start update from the CMS UI.
- System downloads package from GitHub Release asset.
- System verifies checksum before install.
- System creates DB backup + release backup before install.
- System runs Laravel migrations/caches and frontend deployment steps.
- System stores update history/logs.
- Admin can rollback to previous release.

Non-functional:
- Safe by default: no update if dirty working tree, missing backup, checksum mismatch, incompatible PHP/Node, or failed smoke check.
- One update at a time via cache/database lock.
- Server-side only; never expose GitHub token to frontend.
- Works with current VPS layout, not cPanel-only shared hosting.
- Rollback target retained until new version passes smoke check.

Out of scope for v1:
- Auto-update without admin click.
- Multi-server rolling/canary deploy.
- Schema down-migration automation beyond DB restore.
- Marketplace/plugin updater.

---

## Recommended Release Package Shape

GitHub Release assets:
- `web-cms-{version}.tar.gz`
- `web-cms-{version}.sha256`
- optional `web-cms-{version}.minisig` or cosign signature
- `manifest.json`

Bundle layout:
```text
manifest.json
backend/
  app/
  bootstrap/
  config/
  database/
  public/
  resources/
  routes/
  vendor/
  composer.json
  composer.lock
frontend/
  .next/standalone/
  .next/static/
  public/
  package.json
  bun.lock
ops/
  scripts/
```

`manifest.json` fields:
```json
{
  "version": "1.2.3",
  "git_sha": "...",
  "released_at": "2026-05-18T00:00:00Z",
  "min_php": "8.2",
  "min_node": "20",
  "requires_migration": true,
  "artifact": "web-cms-1.2.3.tar.gz",
  "sha256": "...",
  "smoke_paths": ["/", "/api/v1/health", "/admin/login"]
}
```

---

## Server Layout Target

Keep mutable data outside releases:
```text
/var/www/web-cms/
  backend/
    releases/{version}/
    current -> releases/{version}
    shared/.env
    shared/storage/
  frontend/
    releases/{version}/
    current -> releases/{version}
  updates/
    downloads/
    extracted/
    logs/
    backups/
```

Symlinks:
- `backend/current/.env -> ../shared/.env`
- `backend/current/storage -> ../shared/storage`
- Apache document root: `/var/www/web-cms/backend/current/public`
- systemd frontend ExecStart points to `/var/www/web-cms/frontend/current/server.js` or standalone server path.

---

## Phase 1: Update Domain Model + Config

### Task 1: Add updater config

Files:
- Create: `backend/config/updater.php`
- Modify: `backend/.env.example`

Config keys:
- `UPDATER_ENABLED=false`
- `UPDATER_GITHUB_REPO=kwanter/web-cms`
- `UPDATER_GITHUB_TOKEN=` optional for private repo/rate limit
- `UPDATER_CHANNEL=stable`
- `UPDATER_BASE_PATH=/var/www/web-cms`
- `UPDATER_BACKUP_COMMAND=` optional custom DB backup
- `UPDATER_SIGNATURE_PUBLIC_KEY=` optional
- `UPDATER_FRONTEND_SERVICE=web-cms-frontend`
- `UPDATER_QUEUE=updates`

Verify:
- `cd backend && php artisan config:cache`

### Task 2: Add update history table/model

Files:
- Create migration: `backend/database/migrations/*_create_system_updates_table.php`
- Create: `backend/app/Models/SystemUpdate.php`

Columns:
- `id`
- `version`
- `from_version`
- `git_sha`
- `status`: checking|available|downloading|verifying|backing_up|installing|migrating|smoke_testing|completed|failed|rolled_back
- `channel`
- `release_url`
- `artifact_path`
- `checksum`
- `backup_path`
- `started_by`
- `started_at`, `finished_at`
- `logs` JSON/text
- `error` text nullable

Tests:
- migration creates table
- model casts logs, timestamps

Run:
- `cd backend && php artisan test --filter=SystemUpdateTest`

---

## Phase 2: GitHub Release Client

### Task 3: Build GitHub release client service

Files:
- Create: `backend/app/Services/Updater/GitHubReleaseClient.php`
- Test: `backend/tests/Unit/Updater/GitHubReleaseClientTest.php`

Behavior:
- GET `https://api.github.com/repos/{owner}/{repo}/releases/latest`
- Supports token via `Authorization: Bearer`
- Parses version, assets, manifest URL, checksum URL
- Handles 404/rate-limit/network errors cleanly

Tests:
- latest release parsed
- missing artifact rejected
- API error converted to domain exception

### Task 4: Version comparator + compatibility gate

Files:
- Create: `backend/app/Services/Updater/VersionChecker.php`
- Test: `backend/tests/Unit/Updater/VersionCheckerTest.php`

Behavior:
- current version from `config('app.version')` or `VERSION` file
- semver compare only installs newer stable version
- block downgrade unless rollback flow
- block if `min_php` > current PHP

---

## Phase 3: Artifact Download + Verification

### Task 5: Artifact downloader

Files:
- Create: `backend/app/Services/Updater/ArtifactDownloader.php`
- Test: `backend/tests/Unit/Updater/ArtifactDownloaderTest.php`

Behavior:
- stream download to `storage/app/updates/downloads`
- size limit configurable
- temp file then atomic rename
- retry transient 5xx/network failures

### Task 6: Checksum/signature verifier

Files:
- Create: `backend/app/Services/Updater/ArtifactVerifier.php`
- Test: `backend/tests/Unit/Updater/ArtifactVerifierTest.php`

Behavior:
- SHA256 required
- optional signature verification when public key configured
- reject path traversal in tar entries before extraction

Security test cases:
- wrong SHA blocked
- tar contains `../../evil` blocked
- symlink escape blocked

---

## Phase 4: Backup + Install Engine

### Task 7: Backup manager

Files:
- Create: `backend/app/Services/Updater/BackupManager.php`
- Test: `backend/tests/Feature/Updater/BackupManagerTest.php`

Behavior:
- DB backup using configured command or `mysqldump`
- copies/snapshots current release symlink targets
- records backup path in `system_updates`
- refuses update if backup fails

### Task 8: Release installer

Files:
- Create: `backend/app/Services/Updater/ReleaseInstaller.php`
- Test: `backend/tests/Feature/Updater/ReleaseInstallerTest.php`

Behavior:
- extracts to `updates/extracted/{version}`
- moves backend/frontend into release dirs
- links `.env` + `storage`
- maintenance mode on
- swap symlink atomically
- run:
  - `php artisan migrate --force`
  - `php artisan optimize:clear`
  - `php artisan optimize`
  - `php artisan storage:link`
  - `php artisan queue:restart`
  - `systemctl restart web-cms-frontend`
- maintenance mode off after success or rollback

Important:
- Use Symfony Process with timeout.
- Capture stdout/stderr into update logs.
- Never execute arbitrary package scripts from release manifest in v1.

### Task 9: Smoke check + auto rollback

Files:
- Create: `backend/app/Services/Updater/SmokeTester.php`
- Create: `backend/app/Services/Updater/RollbackManager.php`
- Tests: feature tests with fake HTTP/process layer

Behavior:
- smoke check `/api/v1/health`, `/`, `/admin/login`
- if failed after symlink swap: rollback symlink + restart services + restore DB if migrations ran
- mark update failed with log

---

## Phase 5: Queue Job + Artisan Commands

### Task 10: Update job orchestration

Files:
- Create: `backend/app/Jobs/RunSystemUpdate.php`
- Test: `backend/tests/Feature/Updater/RunSystemUpdateTest.php`

Flow:
1. acquire lock `system-update`
2. create/update `SystemUpdate` row
3. download release manifest/assets
4. verify compatibility
5. download artifact
6. verify checksum/signature
7. backup
8. install
9. smoke test
10. mark completed or rollback/failed

### Task 11: Artisan commands

Files:
- Create: `backend/app/Console/Commands/UpdaterCheckCommand.php`
- Create: `backend/app/Console/Commands/UpdaterInstallCommand.php`
- Create: `backend/app/Console/Commands/UpdaterRollbackCommand.php`

Commands:
```bash
php artisan updater:check
php artisan updater:install {version?} --dry-run
php artisan updater:rollback {version?}
```

Tests:
- command output on no update
- dry-run does not mutate symlink
- install dispatches job

---

## Phase 6: Frontend Runtime Update Handling

### Task 12: Package Next.js standalone output correctly

Files:
- Modify: `.github/workflows/release.yml`
- Verify: `frontend/next.config.ts` already has `output: "standalone"`

Release workflow must run:
```bash
cd frontend
bun install --frozen-lockfile
NEXT_PUBLIC_API_URL="$PRODUCTION_API_URL" bun run build
mkdir -p ../build-artifact/frontend
cp -R .next/standalone/* ../build-artifact/frontend/
mkdir -p ../build-artifact/frontend/.next
cp -R .next/static ../build-artifact/frontend/.next/static
cp -R public ../build-artifact/frontend/public
cp package.json bun.lock ../build-artifact/frontend/
```

Important:
- Do not ship raw source-only frontend for production updater.
- Ship built `.next/standalone` so server only swaps/restarts Node app.
- Build-time public env vars must be production values before packaging.

### Task 13: Frontend service deployment

Files:
- Modify: `ops/systemd/web-cms-frontend.service.example`
- Modify: `ops/DEPLOYMENT.md`

Systemd target:
```ini
WorkingDirectory=/var/www/web-cms/frontend/current
ExecStart=/usr/bin/node /var/www/web-cms/frontend/current/server.js
EnvironmentFile=/etc/web-cms/frontend.env
Restart=always
```

Updater install step:
```bash
ln -sfn /var/www/web-cms/frontend/releases/{version} /var/www/web-cms/frontend/current
systemctl restart web-cms-frontend
```

Rollback step:
```bash
ln -sfn /var/www/web-cms/frontend/releases/{previous_version} /var/www/web-cms/frontend/current
systemctl restart web-cms-frontend
```

### Task 14: Frontend update UI in Next dashboard

Alternative to Filament-only UI: add CMS dashboard page inside Next app.

Files:
- Create: `frontend/src/app/cms/dashboard/system-updates/page.tsx`
- Create: `frontend/src/components/cms/system-updates/update-status-card.tsx`
- Create: `frontend/src/components/cms/system-updates/update-history-table.tsx`
- Modify: `frontend/src/lib/cms-admin-client.ts`
- Modify CMS sidebar/nav file after locating exact path.

UI behavior:
- Fetch `GET /api/v1/admin/system-updates`
- Button: Check update → `POST /api/v1/admin/system-updates/check`
- Button: Install → `POST /api/v1/admin/system-updates/install`
- Button: Rollback → `POST /api/v1/admin/system-updates/rollback`
- Poll latest update status every 3s while status active.
- Show current frontend/backend version from API.
- Disable buttons if role not `admin_it`.

Tests:
- Vitest component test for status mapping.
- Client test for API methods.
- Optional Playwright smoke: page loads, check button calls API.

### Task 15: Frontend version display + cache busting

Files:
- Create: `frontend/src/lib/version.ts`
- Modify: root layout/footer/admin layout if desired
- Add build env: `NEXT_PUBLIC_APP_VERSION`, `NEXT_PUBLIC_GIT_SHA`

Behavior:
- Show app version in admin footer/settings.
- After successful install response, frontend detects version mismatch and prompts reload.
- Service worker not present; if later added, updater must invalidate SW cache.

Implementation pattern:
```ts
export const appVersion = process.env.NEXT_PUBLIC_APP_VERSION ?? 'dev'
export const gitSha = process.env.NEXT_PUBLIC_GIT_SHA ?? 'local'
```

### Task 16: Browser-side update completion UX

Files:
- Create: `frontend/src/components/cms/system-updates/update-progress-panel.tsx`

Behavior:
- When backend update job restarts frontend, polling may fail briefly.
- UI should show: "Restarting frontend... reconnecting" not generic error.
- Retry for 60-120s.
- On new version detected, show "Update complete. Reload now".

Important:
- Frontend cannot update itself while JS bundle is loaded in browser; it only shows status, then reloads after backend/service swap.
- The actual frontend update is server-side package swap + Node restart.

---

## Phase 7: Admin API + Filament UI

### Task 17: Admin updater endpoints

Files:
- Modify: `backend/routes/api.php`
- Create: `backend/app/Http/Controllers/Api/V1/Admin/SystemUpdateController.php`
- Test: `backend/tests/Feature/Api/V1/Admin/SystemUpdateApiTest.php`

Routes, admin_it only:
- `GET /api/v1/admin/system-updates` history
- `POST /api/v1/admin/system-updates/check`
- `POST /api/v1/admin/system-updates/install`
- `POST /api/v1/admin/system-updates/rollback`
- `GET /api/v1/admin/system-updates/{id}` logs/status

### Task 13: Filament resource/page

Files:
- Create: `backend/app/Filament/Resources/SystemUpdates/SystemUpdateResource.php` or Filament Page

UI:
- current version card
- latest version card
- buttons: Check Update, Install Update, Rollback
- status timeline/log panel
- disable install if updater disabled or no compatible release

Authorization:
- admin_it only

---

## Phase 7: GitHub Actions Release Builder

### Task 14: Add release workflow

Files:
- Create: `.github/workflows/release.yml`
- Fix or replace current `.github/workflows/deploy.yml` later; current file is malformed/incomplete.

Trigger:
- tag push `v*.*.*`
- manual dispatch with version

Workflow steps:
1. checkout
2. setup PHP/Node
3. backend composer install no-dev optimized
4. frontend bun install --frozen-lockfile + build
5. generate `manifest.json`
6. package tar.gz
7. generate sha256
8. optional sign artifact
9. create GitHub Release + upload assets

Verification in CI:
- backend tests + Pint
- frontend lint/typecheck/test/build
- artifact smoke extraction test

### Task 15: Version source

Files:
- Create root `VERSION`
- Modify `backend/config/app.php` or `backend/config/updater.php` to expose version
- Optional frontend env/build-time version display

Rule:
- Git tag `vX.Y.Z` must match `VERSION`.

---

## Phase 8: Ops Docs + Server Prep

### Task 16: Update ops docs

Files:
- Create: `ops/UPDATE-SYSTEM.md`
- Modify: `ops/DEPLOYMENT.md`
- Add scripts under `ops/scripts/` if needed

Docs include:
- required env vars
- server directory migration from current layout to release layout
- systemd service path update
- backup/restore commands
- release creation steps
- rollback drill

### Task 17: Production readiness checklist

Checklist:
- [ ] `UPDATER_ENABLED=true` only on VPS
- [ ] GitHub token scoped read-only if private repo
- [ ] backups tested
- [ ] rollback tested on staging
- [ ] smoke check URLs configured
- [ ] web user has write permission only to update dirs/shared storage
- [ ] no arbitrary command execution from manifest
- [ ] update lock verified

---

## Verification Plan

Local:
```bash
cd backend
php artisan test --filter=Updater
./vendor/bin/pint --test
php artisan config:cache
php artisan route:cache

cd ../frontend
bun run lint
bun run test
bun run build
```

Integration staging:
```bash
php artisan updater:check
php artisan updater:install --dry-run
php artisan updater:install 1.2.3
./ops/scripts/smoke-check.sh https://staging-domain.test
php artisan updater:rollback
./ops/scripts/smoke-check.sh https://staging-domain.test
```

Security review:
- Verify GitHub token never serialized to frontend/logs.
- Verify artifact checksum mismatch blocks install.
- Verify tar path traversal blocked.
- Verify admin_it required for all update routes.
- Verify update lock prevents concurrent installs.

---

## Rollout Order

1. Build release workflow first, without runtime updater.
2. Build read-only updater check UI/API.
3. Build download/verify only.
4. Build backup + dry-run install.
5. Enable real install on staging.
6. Add rollback.
7. Enable production with `UPDATER_ENABLED=true`.
8. Keep manual SSH deploy path as fallback until 3 successful updates.

---

## Risks + Mitigations

Risk: failed migration corrupts data.
Mitigation: DB backup before migration; staging test; rollback restores DB backup if migration phase reached.

Risk: updater can become RCE vector.
Mitigation: only GitHub Releases from configured repo; checksum required; signature optional; no manifest scripts v1; admin_it only; token server-side.

Risk: filesystem permissions break install.
Mitigation: preflight command checks dirs writable before download/install.

Risk: frontend restart needs sudo.
Mitigation: provide narrow sudoers rule for `systemctl restart web-cms-frontend`, or run queue worker under deploy user with service permission.

Risk: cPanel/shared hosting lacks symlink/systemd.
Mitigation: v1 supports VPS release-layout only; document cPanel as manual/fallback.

---

## Decision Needed Before Implementation

Choose update mode:

A. VPS release updater (recommended): safest, supports symlink rollback, systemd restart.
B. Git pull updater: simpler, but less package-like and rollback weaker.
C. cPanel-compatible zip overwrite: possible, but more fragile and host-dependent.

Recommended: A.
