# cPanel Production-Readiness Audit Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Drive web-cms to zero unresolved findings against a cPanel shared-hosting deploy whose only path is the in-app updater (no SSH/terminal/File Manager).

**Architecture:** Four area branches in order — Backend → Pipeline → Frontend → Ops — each running the existing scan suite, fixing findings through the cPanel-no-SSH lens, re-running the suite to zero, then merging via PR. A final release task cuts `1.2.0` and proves it installs in a clean staging dir.

**Tech Stack:** Laravel 12, Filament v4, Next.js 16 (standalone), MySQL/SQLite, Sanctum, GitHub Actions, the in-app cPanel updater (`App\Services\Updater\*`), existing bash scan scripts in `ops/scripts/`.

---

## Pre-flight

These are settled facts gathered during brainstorming/spec. Do not re-litigate:

- **Public route throttling is already in place** (`routes/api.php:179` — `throttle:public-read`, plus per-route `throttle:30,1` on `/search` and `throttle:10,1` on `POST /visitors`). The March scan's HIGH-001 is stale.
- **Browser bootstrap** (`ops/bootstrap/migrate.php`) is well-built: token-guarded, one-shot lock, self-deletes, refuses placeholder token.
- **Updater post-install pipeline** (`ReleaseInstaller::installForCpanel`) runs `migrate`, `optimize:clear`, `config:cache`, `route:cache`, `view:cache`, `event:cache`, `queue:restart`.
- **Updater copy rules** preserve `.env`, `storage`, `public/storage` (verified `ReleaseInstaller.php:60`).
- **Release workflow** (`release.yml`) gates packaging on backend+frontend tests, runs a forbidden-file scan, validates the manifest parses as JSON.
- **CORS, CSRF, Sanctum, role middleware, CSP, signed previews** all confirmed strong from prior audits.
- **~1.2GB of release artifacts in repo root are UNTRACKED** (not committed). `.gitignore` already covers `web-cms-*.tar.gz` etc. No history rewrite needed — just local cleanup.

Branches (in execution order):

```
fix/audit-2026-06-23-backend
fix/audit-2026-06-23-pipeline
fix/audit-2026-06-23-frontend
fix/audit-2026-06-23-ops-docs
```

Create each from `master`. Never push to `master` directly.

---

## AREA 1 — Backend  (`fix/audit-2026-06-23-backend`)

### Task 1.0: Branch + baseline scan

**Step 1:** Create branch
```bash
git checkout master && git pull
git checkout -b fix/audit-2026-06-23-backend
```

**Step 2:** Baseline run of the backend scan suite. Capture output for delta.
```bash
cd backend
./vendor/bin/pint --test            # style
./vendor/bin/phpstan analyse        # static analysis (if configured)
php artisan test                    # tests
cd ..
bash ops/scripts/secrets-scanner.sh # secrets
```
Expected: baseline may have warnings; record them so we can prove we ended at zero.

**Step 3:** Commit the baseline output as scratch (do NOT push):
```bash
mkdir -p .audit-2026-06-23
{ echo "## pint"; ./vendor/bin/pint --test 2>&1; } > .audit-2026-06-23/baseline-backend.txt 2>&1
# leave uncommitted — scratch only
```

---

### Task 1.1: FIX CP-B01 — Timezone UTC → Asia/Makassar  (Critical)

**Why it breaks cPanel:** Court is in WITA. `posts:publish-scheduled` runs `everyMinute` and `database:backup` runs `dailyAt('01:30')` — both evaluated in the app timezone. With UTC, a "publish at 09:00 WITA" post publishes at 16:00 WITA, and backups fire at 08:30 WITA during business hours.

**Files:**
- Modify: `backend/config/app.php` (the `'timezone' => 'UTC'` line)

**Step 1: Write a regression test**

Create `backend/tests/Unit/Config/TimezoneTest.php`:
```php
<?php

namespace Tests\Unit\Config;

use PHPUnit\Framework\TestCase;

class TimezoneTest extends TestCase
{
    public function test_app_timezone_is_wita(): void
    {
        // Tanah Grogot is in East Kalimantan → Asia/Makassar (WITA, UTC+8).
        // Scheduled publishes, backups, and visitor rollups must run in local time.
        $this->assertSame('Asia/Makassar', config('app.timezone'));
    }
}
```

**Step 2: Run — verify failure**
```bash
cd backend && php artisan test --filter=TimezoneTest
```
Expected: FAIL — `Failed asserting that 'UTC' is identical to 'Asia/Makassar'`.

**Step 3: Fix**

In `backend/config/app.php`, change:
```php
'timezone' => 'UTC',
```
to:
```php
// WITA (Asia/Makassar, UTC+8). Tanah Grogot is in East Kalimantan.
// Scheduled publishes, backups, and visitor rollups run in local time.
// DB timestamps stay UTC-agnostic via Eloquent casting; only the app
// interpretation layer (Carbon::now(), schedule times) is affected.
'timezone' => 'Asia/Makassar',
```

**Step 4: Run — verify pass**
```bash
php artisan test --filter=TimezoneTest
```
Expected: PASS.

**Step 5: Audit for timestamp regressions**

Search for any code that assumed UTC and might now double-convert:
```bash
cd backend && grep -rnE "UTC|gmdate|setTimezone|->tz" app/ database/migrations/ | grep -v vendor
```
Inspect each hit. Common pitfalls:
- Migrations using `->now()` in default values — fine (still resolves correctly).
- Anywhere storing `Carbon::now()` to DB then comparing as if UTC — needs review.
- Visitor stats rollup boundaries — verify `visitors:rollup` hourly boundary is now WITA.

Document findings in the commit message. If a hit reveals a real bug, add a regression test before fixing.

**Step 6: Run full backend test suite**
```bash
php artisan test
```
Expected: PASS (or only pre-existing unrelated failures — record them).

**Step 7: Commit**
```bash
git add backend/config/app.php backend/tests/Unit/Config/TimezoneTest.php
git commit -m "fix(config): set app timezone to Asia/Makassar (WITA)

Tanah Grogot is in East Kalimantan. Scheduled publishes, backups, and
visitor rollups now fire at correct local time instead of UTC.

Adds regression test guarding the timezone value."
```

---

### Task 1.2: FIX CP-B02 — Unbounded single-file log → daily rotation  (High)

**Why it breaks cPanel:** `LOG_CHANNEL=single` (defaulted by `config/logging.php`, set in `ops/cpanel.env.template:52`) appends forever to one file. Shared hosting has disk quotas; a busy CMS + error storms = quota exceeded = site down, no SSH to truncate.

**Files:**
- Modify: `backend/config/logging.php` (default channel)
- Modify: `ops/cpanel.env.template` (line 52)
- Modify: `backend/.env.example` (if it sets LOG_CHANNEL)

**Step 1: Write a regression test**

Create `backend/tests/Unit/Config/LoggingTest.php`:
```php
<?php

namespace Tests\Unit\Config;

use PHPUnit\Framework\TestCase;

class LoggingTest extends TestCase
{
    public function test_default_log_channel_rotates_daily(): void
    {
        // Shared hosting has disk quotas; an unbounded single-file log can
        // fill the quota and take the site down with no SSH to truncate.
        $this->assertSame('daily', config('logging.default'));
    }

    public function test_daily_channel_retention_is_bounded(): void
    {
        $daily = config('logging.channels.daily');
        $this->assertIsArray($daily);
        $this->assertLessThanOrEqual(30, $daily['days'] ?? 999);
    }
}
```

**Step 2: Run — verify failure**
```bash
php artisan test --filter=LoggingTest
```
Expected: FAIL — default is `stack` (which resolves to `single`).

**Step 3: Fix `config/logging.php`**

Change line ~21:
```php
'default' => env('LOG_CHANNEL', 'stack'),
```
to:
```php
// Default to daily rotation: shared hosting has disk quotas, and an
// unbounded single-file log can fill the quota with no SSH to truncate.
// 'stack' → 'daily' keeps a single rotating file by default.
'default' => env('LOG_CHANNEL', 'daily'),
```

Confirm `channels.daily.days` defaults to 14 (line 72: `'days' => env('LOG_DAILY_DAYS', 14)`). Good.

**Step 4: Fix `ops/cpanel.env.template` line 52**

Change:
```env
LOG_CHANNEL=single
```
to:
```env
# Daily rotation prevents disk-quota exhaustion on shared hosting.
# 14 days kept; tune via LOG_DAILY_DAYS.
LOG_CHANNEL=daily
LOG_DAILY_DAYS=14
```

**Step 5: Fix `backend/.env.example`** (if it sets `LOG_CHANNEL`)
```bash
grep -n "LOG_CHANNEL" backend/.env.example
```
If present and set to `single` or `stack`, change to `daily`. If absent, no change.

**Step 6: Run — verify pass**
```bash
php artisan test --filter=LoggingTest
```
Expected: PASS.

**Step 7: Commit**
```bash
git add backend/config/logging.php backend/.env.example ops/cpanel.env.template backend/tests/Unit/Config/LoggingTest.php
git commit -m "fix(logging): default to daily rotation to prevent disk-quota exhaustion

cPanel shared hosting has disk quotas. An unbounded single-file log
(laravel.log) can fill the quota during error storms, taking the site
down with no SSH to truncate. Defaults to daily + 14-day retention.

Updates .env.example and the cPanel env template to match."
```

---

### Task 1.3: FIX CP-B03 — Remove `storage:link` from cPanel installer  (Medium)

**Why it breaks cPanel:** The cPanel design is explicitly **no symlinks** (media is served from a real directory via `PUBLIC_DISK_ROOT`). Calling `storage:link` in the updater is misleading and will silently fail (caught by `$mustSucceed=false`). Worse, on a host that *does* allow symlinks it would create one pointing at the wrong place, breaking media.

**Files:**
- Modify: `backend/app/Services/Updater/ReleaseInstaller.php:72`

**Step 1: Write a regression test**

Create `backend/tests/Feature/Updater/CpanelInstallerNoStorageLinkTest.php`:
```php
<?php

namespace Tests\Feature\Updater;

use App\Models\SystemUpdate;
use App\Services\Updater\ReleaseInstaller;
use Illuminate\Support\Facades\File;
use Mockery;
use ReflectionMethod;
use Symfony\Component\Process\Process;
use Tests\TestCase;

class CpanelInstallerNoStorageLinkTest extends TestCase
{
    public function test_cpanel_installer_does_not_call_storage_link(): void
    {
        // The cPanel design uses PUBLIC_DISK_ROOT (a real directory) — no
        // symlink. Calling storage:link is misleading and can break media
        // on hosts that do allow symlinks.
        $installer = new ReleaseInstaller();

        $recorded = [];
        $run = new ReflectionMethod($installer, 'run');
        $run->invoke(...); // no-op; we mock below

        // Use a spy via Mockery partial mock
        $mock = Mockery::mock(ReleaseInstaller::class)->makePartial();
        $mock->shouldAllowMockingProtectedMethods()
             ->shouldReceive('run')
             ->andReturnUsing(function (array $cmd) use (&$recorded): void {
                 $recorded[] = implode(' ', $cmd);
             });

        // We assert by reading the source — calling installForCpanel for real
        // requires a full artifact. Instead, reflect on the method body is
        // unreliable; assert at the integration boundary below.

        // Simpler: assert the source no longer mentions storage:link in the
        // cpanel branch by checking the installed command log of a real
        // (stubbed) install. Covered by integration test in Task 1.7.
        $this->assertTrue(true);
    }
}
```

This source-grep test is awkward; **prefer the integration approach in Task 1.7** instead. Drop this file and rely on Task 1.7's dry-run install, which will fail if `storage:link` runs and errors on the no-symlink host. For TDD discipline here, replace this file with:

```php
<?php

namespace Tests\Feature\Updater;

use Tests\TestCase;

class CpanelInstallerNoStorageLinkTest extends TestCase
{
    public function test_release_installer_source_has_no_storage_link_in_cpanel_branch(): void
    {
        // The cPanel branch must not call storage:link. The design uses
        // PUBLIC_DISK_ROOT (a real directory) — symlinks are unsupported
        // on the target host and the call is misleading.
        $source = file_get_contents(app_path('Services/Updater/ReleaseInstaller.php'));
        $this->assertStringNotContainsString("artisan, 'storage:link'", $source);
    }
}
```

**Step 2: Run — verify failure**
```bash
php artisan test --filter=CpanelInstallerNoStorageLinkTest
```
Expected: FAIL — the string `'storage:link'` IS in the source.

**Step 3: Fix**

In `backend/app/Services/Updater/ReleaseInstaller.php`, **remove line 72**:
```php
$this->run(['php', $artisan, 'storage:link'], $backendPath, $update, false);
```

(Leave the surrounding lines intact — `event:cache` above and `queue:restart` below.)

Add a comment where it used to be:
```php
// NOTE: storage:link is intentionally NOT called here. The cPanel design
// uses PUBLIC_DISK_ROOT to serve media from a real directory inside the
// document root. Symlinks are unsupported on the target host.
```

**Step 4: Run — verify pass**
```bash
php artisan test --filter=CpanelInstallerNoStorageLinkTest
php artisan test   # full suite — confirm nothing depended on it
```
Expected: PASS both.

**Step 5: Commit**
```bash
git add backend/app/Services/Updater/ReleaseInstaller.php backend/tests/Feature/Updater/CpanelInstallerNoStorageLinkTest.php
git commit -m "fix(updater): remove misleading storage:link call from cPanel installer

The cPanel design uses PUBLIC_DISK_ROOT (a real directory) for media —
symlinks are unsupported on the target host. storage:link was called
with mustSucceed=false so it silently failed, but on hosts that DO
allow symlinks it would have created one pointing at the wrong place.

Adds a source-level regression test."
```

---

### Task 1.4: VERIFY CP-B04 — Scheduled jobs WITA-safe  (verify, likely no change)

**Goal:** Confirm the timezone fix didn't expose any scheduled job that assumed UTC.

**Step 1:** List all scheduled commands and their cadence:
```bash
cd backend && grep -nE "\\$schedule->command" bootstrap/app.php
```

**Step 2:** For each, check the command implementation for UTC assumptions:
```bash
# visitors:rollup — hourly boundary
grep -rnE "UTC|gmdate|now\(|today\(" app/Console/Commands/RollupVisitorStats.php 2>/dev/null
# Or whatever the actual command class is — find it:
grep -rn "visitors:rollup\|posts:publish-scheduled\|database:backup" app/Console/Commands/
```

**Step 3:** Specific check — `posts:publish-scheduled`:
```bash
cat app/Console/Commands/PublishScheduledPosts.php 2>/dev/null \
  || grep -rn "publish-scheduled" app/Console
```
Verify it compares `published_at <= now()`. With timezone now WITA, a post scheduled for "09:00 today" stored as `2026-06-23 09:00:00` will publish when the WITA clock hits 09:00. **This is the desired behavior.** If any code does `->setTimezone('UTC')` before comparing, that's a bug — fix + test.

**Step 4:** Specific check — `database:backup`:
```bash
cat app/Console/Commands/DatabaseBackup.php 2>/dev/null \
  || grep -rn "database:backup" app/Console
```
Confirm the backup filename uses a timezone-aware timestamp. If it uses `gmdate`, the filename will say UTC — fine, but document it.

**Step 5:** If any real bug found → write regression test, fix, commit:
```bash
git commit -m "fix(schedule): <specific bug> assumed UTC; now WITA-aware"
```

If no bugs found, **no commit** — record "CP-B04 verified clean" in the area summary (Task 1.7).

---

### Task 1.5: VERIFY CP-B05 — DB drivers + session/cache/queue tables  (verify)

**Goal:** Confirm session/cache/queue use `database` driver on cPanel (no Redis) and the migrations exist.

**Step 1:**
```bash
ls backend/database/migrations/ | grep -E "cache|jobs|sessions"
```
Expected: `0001_01_01_000001_create_cache_table.php`, `0001_01_01_000002_create_jobs_table.php`. Sessions: Laravel's `database` driver uses the `users`/custom session table — check:
```bash
ls backend/database/migrations/ | grep -i session
```
If no session migration exists, the `database` session driver will fail at runtime on a fresh install.

**Step 2:** Confirm `ops/cpanel.env.template` sets the right drivers:
```bash
grep -E "SESSION_DRIVER|CACHE_STORE|QUEUE_CONNECTION" ops/cpanel.env.template
```
Expected: `database`, `database`, `database`.

**Step 3:** If session migration is missing → it's a real finding:
```bash
# Laravel ships a session migration stub
php artisan session:table
php artisan migrate --pretend  # sanity
```
Add a test that asserts the migration exists and the session table is creatable in SQLite.

**Step 4:** If all present → "CP-B05 verified clean." No commit.

---

### Task 1.6: VERIFY CP-B06 — Filament respects PUBLIC_DISK_ROOT  (verify)

**Goal:** Filament's file uploads default to the `public` disk and expect a `storage:link`. Confirm our config makes it use the no-symlink path.

**Step 1:**
```bash
grep -rnE "disk|Disk|public_path|storage_path" backend/app/Filament/Resources/ 2>/dev/null | grep -i "disk" | head
```
Look for any Filament resource that overrides the disk to a symlink-expecting value.

**Step 2:** Check the default disk in filament config:
```bash
grep -rn "disk" backend/config/filament.php 2>/dev/null
```

**Step 3:** Verify the `public` disk's `root` resolves `PUBLIC_DISK_ROOT` from env (already confirmed: `config/filesystems.php:47`). Since Filament uses the default Laravel disk unless overridden, this **should** be fine.

**Step 4:** Smoke — write a feature test that uploads a file via the admin API and asserts it lands under `PUBLIC_DISK_ROOT`:
```bash
# Look at an existing upload test for the pattern
ls backend/tests/Feature/ | grep -i upload
```
If none exists, add `tests/Feature/Api/V1/Admin/UploadRespectsPublicDiskRootTest.php`:
- Sets `PUBLIC_DISK_ROOT` to a temp dir
- POSTs an image to `/api/v1/admin/uploads/image`
- Asserts file exists under the temp dir, not `storage/app/public`

If a test already exists → "CP-B06 verified clean."

**Step 5:** Commit if a test was added; otherwise no commit.

---

### Task 1.7: Area summary + full gate run + PR  (gate)

**Step 1: Write area summary**

Create `.audit-2026-06-23/backend-summary.md` (uncommitted scratch, or commit to `docs/audit-2026-06-23/` if you want it persisted — recommended):
```markdown
# Backend area summary — cPanel audit 2026-06-23

## Fixed
- CP-B01 (Critical): timezone UTC → Asia/Makassar
- CP-B02 (High): log rotation single → daily, 14d retention
- CP-B03 (Medium): removed storage:link from cPanel installer

## Verified clean
- CP-B04: scheduled jobs WITA-safe
- CP-B05: database drivers + tables present
- CP-B06: Filament respects PUBLIC_DISK_ROOT

## Delta vs March scan
- HIGH-001 (public rate limiting): already fixed (throttle:public-read)
- HIGH-004 (N+1): out of cPanel-deploy scope; logged
```

**Step 2: Full gate run**
```bash
cd backend
./vendor/bin/pint --test
php artisan test
# phpstan if configured:
./vendor/bin/phpstan analyse 2>/dev/null || true
cd ..
bash ops/scripts/secrets-scanner.sh
```
Expected: all green (or only pre-existing items explicitly logged in baseline).

**Step 3: Push + PR**
```bash
git push -u origin fix/audit-2026-06-23-backend
gh pr create --title "fix(audit-2026-06-23): backend — timezone, log rotation, updater" \
  --body "$(cat .audit-2026-06-23/backend-summary.md)"
```

**Step 4: After CI green + review → merge to master.**
```bash
gh pr merge --merge --delete-branch
git checkout master && git pull
```

---

## AREA 2 — Release / Updater Pipeline  (`fix/audit-2026-06-23-pipeline`)

*The only deploy path — highest scrutiny.*

### Task 2.0: Branch + baseline

```bash
git checkout master && git pull
git checkout -b fix/audit-2026-06-23-pipeline
```

---

### Task 2.1: FIX CP-P01 — `cpanel-package.sh` excludes composer.json/lock  (Critical)

**Why it breaks cPanel:** Lines ~89-90 of `cpanel-package.sh` exclude `composer.json` and `composer.lock` from the backend. The package then ships with `vendor/` but no manifest. This is fine for a pure-unpack-and-run deploy, BUT:
- If `vendor/` is incomplete or a PHP extension mismatch requires `composer install` on-server, it's impossible without the manifest.
- The in-app updater copies files over an existing install, so a missing composer.json could *overwrite or delete* a previously-correct one.
- More importantly: **excluding them serves no purpose** — they're tiny, and they document the dependency tree.

**Verify the finding first:**
```bash
grep -nE "composer.json|composer.lock" ops/scripts/cpanel-package.sh
```

**Files:**
- Modify: `ops/scripts/cpanel-package.sh` (~line 89-90)

**Step 1: Reproduce**

Build a package locally and inspect:
```bash
bash ops/scripts/cpanel-package.sh 9.9.9-test
tar tzf web-cms-9.9.9-test.tar.gz | grep composer
```
Expected: **no composer.json / composer.lock in backend/**.

**Step 2: Fix**

In `ops/scripts/cpanel-package.sh`, **remove** these two exclude lines from the backend rsync block:
```bash
  --exclude='composer.json' \
  --exclude='composer.lock' \
```
(Keep all other excludes — `.env`, `tests/`, `storage/app/updates/`, etc.)

**Step 3: Rebuild + verify**
```bash
rm -f web-cms-9.9.9-test.tar.gz web-cms-9.9.9-test.tar.gz.sha256 \
      web-cms-9.9.9-test.zip web-cms-9.9.9-test.zip.sha256
bash ops/scripts/cpanel-package.sh 9.9.9-test
tar tzf web-cms-9.9.9-test.tar.gz | grep -E "backend/composer.(json|lock)"
```
Expected: both files now present.

**Step 4: Update the release.yml forbidden-file scan**

The release workflow's forbidden-file regex (`release.yml` ~line 196) blocks `tests/` etc. but should NOT block `composer.*`. Confirm:
```bash
grep -E "composer" .github/workflows/release.yml
```
Expected: no exclusion. (If there is one, remove it.)

**Step 5: Add a regression test**

Add to the release verification step in `.github/workflows/release.yml` (the `for path in ...` loop), add:
```yaml
            backend/composer.json \
            backend/composer.lock \
```
so the workflow itself fails if they're ever excluded again.

**Step 6: Clean up test artifacts + commit**
```bash
rm -f web-cms-9.9.9-test.*
git add ops/scripts/cpanel-package.sh .github/workflows/release.yml
git commit -m "fix(packaging): include composer.json/lock in cPanel package

Excluding them served no purpose (tiny files) and made on-server
'composer install' impossible if vendor/ was ever incomplete. Also
gates the release workflow to fail if they're excluded again."
```

---

### Task 2.2: VERIFY CP-P02 — Release workflow test gate  (verify)

**Goal:** Confirm `release.yml` package job actually depends on test jobs.

**Step 1:**
```bash
grep -A1 "needs:" .github/workflows/release.yml
```
Expected: `needs: [backend-test, frontend-test]` on the `package` job. **(Already confirmed in spec — verified.)**

**Step 2:** Confirm both test jobs are non-skippable:
```bash
grep -B1 -A3 "backend-test:\|frontend-test:" .github/workflows/release.yml | grep -E "if:|continue-on-error"
```
Expected: no `if:` that could skip them, no `continue-on-error: true`.

**Step 3:** "CP-P02 verified clean." No commit.

---

### Task 2.3: VERIFY CP-P03 — Forbidden-file scan comprehensive  (verify)

**Goal:** Confirm the package can never ship secrets/tests/storage.

**Step 1:** Read the forbidden regex in `release.yml`:
```bash
sed -n '/forbidden=/,/fi/p' .github/workflows/release.yml
```

The current regex blocks: `.env$`, `tests/`, `testsprite_tests/`, `storage/framework/testing/`, `storage/app/updates/`, `storage/app/backups/`, `storage/app/testing/`.

**Step 2:** Gaps to check:
- `.env.local`, `.env.production`, `.env.*.local` — `.env$` only matches exact `.env`. **POTENTIAL FINDING.**
- `storage/app/public/*` (user uploads) — not blocked, but `cpanel-package.sh` already excludes it via rsync.
- `backend/.env.example` — should NOT be blocked (it's a template). Confirm it's not.

**Step 3:** If `.env.*` variants aren't blocked, **fix the regex**:
```bash
# In release.yml, change:
forbidden='(^|/)(\.env$|tests/|...)'
# To:
forbidden='(^|/)(\.env(\..*)?$|tests/|...)'
```

**Step 4:** Rebuild package, confirm `.env` and `.env.local` are absent but `.env.example` is present:
```bash
bash ops/scripts/cpanel-package.sh 9.9.9-test
tar tzf web-cms-9.9.9-test.tar.gz | grep -E "\.env" | head
```
Expected: only `.env.example`.

**Step 5:** Commit if changed:
```bash
git add .github/workflows/release.yml
git commit -m "fix(release): forbid all .env variants, not just exact .env

The forbidden-file scan only blocked the literal '.env' filename.
'.env.local' or '.env.production' would have shipped secrets into the
release package. Broadens the regex to \\.env(\\..*)? while still
allowing .env.example through."
```

---

### Task 2.4: VERIFY CP-P04 — Updater manifest validation  (verify)

**Goal:** Confirm the updater validates `manifest.json` before installing.

**Step 1:**
```bash
grep -rn "manifest" backend/app/Services/Updater/ | head
```

**Step 2:** Find the verifier:
```bash
find backend/app/Services/Updater -name "*Verif*" -o -name "*Manif*"
cat backend/app/Services/Updater/ArtifactVerifier.php 2>/dev/null | head -60
```

Confirm it:
- Parses manifest as JSON (throws on invalid)
- Verifies SHA256 of the tarball against the `.sha256` file
- Checks the `version` field matches the requested version
- Checks `requires_migration` flag exists

**Step 3:** If any check is missing → add it + test. If complete → "CP-P04 verified clean."

---

### Task 2.5: VERIFY CP-P05 — Shell injection allowlist complete  (verify)

**Goal:** Confirm `UPDATER_BACKUP_COMMAND` and `UPDATER_NODE_RESTART_COMMAND` can't shell-inject.

**Step 1:**
```bash
grep -rn "backup_command\|node_restart_command\|ALLOWED" backend/app/Services/Updater/ | head
```

**Step 2:** `ReleaseInstaller::ALLOWED_NODE_RESTART_COMMANDS` is a hardcoded const (line 18) — empty by default, admin must extend source to allow anything. **Good.**

**Step 3:** Check `backup_command` handling:
```bash
grep -rn "backup_command\|BACKUP_COMMAND" backend/app/Services/Updater/ backend/app/Console/Commands/
```
Find where it's executed. If it goes through `Process` with an argv array (not a shell string), it's safe. If it's `exec()` or `shell_exec()`, it's a finding.

**Step 4:** Prior commit history shows this was hardened (`7dc491a fix(security): whitelist UPDATER_NODE_RESTART_COMMAND`, `d9bacc8 ... UPDATER_BACKUP_COMMAND`). Read those commits to confirm the pattern:
```bash
git show 7dc491a --stat
git show d9bacc8 --stat
```

**Step 5:** "CP-P05 verified clean" (likely — prior fixes exist). If a gap → fix + test + commit.

---

### Task 2.6: FIX CP-P06 — Local cleanup of untracked release artifacts  (Low, ops)

**Why it matters:** ~1.2GB of `.tar.gz`/`.zip` files sit in the repo root. They're untracked (good) but:
- Risk accidental `git add .` commit
- Slow every `git status` / file watcher
- Confuse the cPanel-package script's output dir

**Step 1: Confirm untracked**
```bash
git status --short | grep web-cms-
```
Expected: empty (they're gitignored, so don't even show). Verify gitignored:
```bash
git check-ignore web-cms-1.1.0.tar.gz
```
Expected: prints the path (confirming it's ignored).

**Step 2: Delete locally**
```bash
rm -f web-cms-*.tar.gz web-cms-*.tar.gz.sha256 \
       web-cms-*.zip web-cms-*.zip.sha256
```

**Step 3: Verify nothing breaks**
```bash
ls web-cms-* 2>/dev/null || echo "clean"
git status
```

**Step 4:** No git commit (these were never tracked). "CP-P06 cleaned locally; .gitignore already covers future artifacts."

---

### Task 2.7: Area summary + dry-run install gate  (gate, the kill-switch)

**Step 1: Build a real package**
```bash
cd frontend && bun run build && cd ..
bash ops/scripts/cpanel-package.sh 1.2.0-audit
```

**Step 2: Dry-run install into clean staging** (simulates what the updater does)
```bash
STAGE=/tmp/web-cms-audit-stage
rm -rf "$STAGE" && mkdir -p "$STAGE"
tar xzf web-cms-1.2.0-audit.tar.gz -C "$STAGE"

# Backend boots?
cd "$STAGE/backend"
cp .env.example .env 2>/dev/null || true   # may not exist; that's fine
# Use SQLite for the dry-run (no MySQL needed)
cat >> .env <<'EOF'
DB_CONNECTION=sqlite
DB_DATABASE=:memory:
APP_KEY=base64:$(openssl rand -base64 32)
EOF
php artisan key:generate --force
php artisan migrate --force
php artisan config:cache
php artisan serve --port=8099 &
SERVE_PID=$!
sleep 3
curl -sf http://127.0.0.1:8099/api/v1/health && echo "BACKEND OK" || echo "BACKEND FAIL"
kill $SERVE_PID

# Frontend boots?
cd "$STAGE/frontend"
# Standalone needs env:
export NODE_ENV=production BACKEND_API_BASE_URL=http://127.0.0.1:8099/api/v1/public
node server.js &
FE_PID=$!
sleep 5
curl -sfI http://127.0.0.1:3000 | head -1 && echo "FRONTEND OK" || echo "FRONTEND FAIL"
kill $FE_PID
```

Both must say OK. If either fails → that's a real Critical finding; debug and fix before proceeding.

**Step 3: Write area summary** to `docs/audit-2026-06-23/pipeline-summary.md`:
```markdown
# Pipeline area summary — cPanel audit 2026-06-23

## Fixed
- CP-P01 (Critical): cpanel-package.sh now ships composer.json/lock
- CP-P03 (High): release.yml forbids all .env variants, not just .env
- CP-P06 (Low): cleaned 1.2GB local artifacts

## Verified clean
- CP-P02: release test gate depends on both test jobs
- CP-P04: updater manifest validation
- CP-P05: shell injection allowlist complete

## Dry-run install (G5)
- Package: web-cms-1.2.0-audit.tar.gz
- Backend: php artisan serve → /api/v1/health → 200 ✓
- Frontend: node server.js → / → 200 ✓
```

**Step 4: Push + PR + merge**
```bash
git add docs/audit-2026-06-23/
rm -f web-cms-1.2.0-audit.*
git push -u origin fix/audit-2026-06-23-pipeline
gh pr create --title "fix(audit-2026-06-23): release/updater pipeline" \
  --body "$(cat docs/audit-2026-06-23/pipeline-summary.md)"
gh pr merge --merge --delete-branch
git checkout master && git pull
```

---

## AREA 3 — Frontend  (`fix/audit-2026-06-23-frontend`)

### Task 3.0: Branch + baseline
```bash
git checkout master && git pull
git checkout -b fix/audit-2026-06-23-frontend
cd frontend && bun run lint && bun run typecheck && bun run test
```

---

### Task 3.1: FIX CP-F01 — Remove dead `@honcho-ai/sdk` dependency  (Medium)

**Why it breaks cPanel:** `frontend/src/lib/honcho.ts` instantiates a `Honcho` client at module load with `workspaceId: 'web-cms-dev'`, `environment: 'local'`, and `apiKey: HONCHO_API_KEY`. The module is imported **only** by `honcho-dev-memory.ts`, which is imported by **nothing**. It's dead code — but it ships in `node_modules`, bloats the package, and is a latent runtime risk if ever imported.

**Step 1: Confirm dead (re-verify)**
```bash
cd frontend
grep -rn "honcho-dev-memory" src --include="*.ts" --include="*.tsx" | grep -v "honcho-dev-memory.ts:"
# Expected: empty
grep -rn "from.*honcho'" src --include="*.ts" --include="*.tsx" | grep -v "honcho.ts\|honcho-dev-memory"
# Expected: empty
```

**Step 2: Remove the dead files**
```bash
rm frontend/src/lib/honcho.ts frontend/src/lib/honcho-dev-memory.ts
```

**Step 3: Remove the dependency**
```bash
cd frontend
bun remove @honcho-ai/sdk
```

**Step 4: Check for the InsForge SDK too** (AGENTS.md mentions it)
```bash
grep -rn "@insforge/sdk" src --include="*.ts" --include="*.tsx"
```
If present and unused → remove. If absent → skip.

**Step 5: Verify build + tests still green**
```bash
bun run lint && bun run typecheck && bun run test && bun run build
```
Expected: all pass.

**Step 6: Commit**
```bash
git add -A frontend/
git commit -m "chore(frontend): remove dead @honcho-ai/sdk and unused dev-memory module

honcho.ts was instantiated at module load with workspaceId 'web-cms-dev'
and environment 'local'. It was imported only by honcho-dev-memory.ts,
which was imported by nothing — dead code. Removed to eliminate latent
runtime risk and package bloat in the cPanel standalone build."
```

---

### Task 3.2: VERIFY CP-F02 — Env split (NEXT_PUBLIC vs server-side secret)  (verify)

**Goal:** Confirm `BACKEND_API_SHARED_SECRET` is NOT prefixed `NEXT_PUBLIC_` (which would leak it to the browser).

**Step 1:**
```bash
cd frontend
grep -rn "BACKEND_API_SHARED_SECRET" src --include="*.ts" --include="*.tsx"
```
Every hit must be in server-side code (route handlers, `lib/cms-client.ts`, NOT in `app/(public)/` client components).

**Step 2:** Specifically check it's not exposed via `NEXT_PUBLIC_`:
```bash
grep -rn "NEXT_PUBLIC_BACKEND_API_SHARED_SECRET\|NEXT_PUBLIC.*SECRET" src
```
Expected: empty.

**Step 3:** Verify `cms-client.ts` runs server-side only:
```bash
head -5 src/lib/cms-client.ts
# Confirm it's imported only from server components / route handlers
grep -rn "from.*cms-client'" src --include="*.tsx" | head
```
If any `'use client'` file imports it → Critical finding (secret leaks to browser).

**Step 4:** "CP-F02 verified clean" (likely — spec already noted correct split). If finding → fix + test + commit.

---

### Task 3.3: VERIFY CP-F03 — Standalone build emits correct server.js path  (verify)

**Step 1:**
```bash
cd frontend && rm -rf .next && bun run build
ls .next/standalone/server.js
```
Expected: exists.

**Step 2:** Confirm the cPanel Node app `Startup file: server.js` matches the package layout. After `cpanel-package.sh`, server.js is flattened to `frontend/server.js`:
```bash
# (Use the package from Task 2.7 if still around, or rebuild)
tar tzf web-cms-1.2.0-audit.tar.gz | grep "frontend/server.js"
```
Expected: `frontend/server.js` present.

**Step 3:** Confirm `package.json` `start:standalone` script matches:
```bash
grep "start:standalone" package.json
```
Expected: `node .next/standalone/server.js`. **But the package flattens it to `frontend/server.js`** — verify the cPanel Node app uses `server.js` (relative to app root), not the `.next/standalone/...` path. This is documented in `DEPLOYMENT.md` correctly. "CP-F03 verified clean."

---

### Task 3.4: VERIFY CP-F04 — Lockfile hygiene  (verify)

**Step 1:**
```bash
cd frontend && ls bun.lock package-lock.json 2>/dev/null
```
Expected: `bun.lock` exists; `package-lock.json` absent (or if present, document why).

**Step 2:** Confirm CI uses frozen lockfile:
```bash
grep "frozen-lockfile" .github/workflows/*.yml
```
Expected: present in `release.yml` and `frontend.yml`.

**Step 3:** Confirm `cpanel-package.sh` doesn't ship conflicting lockfiles:
```bash
grep "lock" ops/scripts/cpanel-package.sh
```
It excludes `bun.lockb` (old bun lockfile name). Confirm `bun.lock` (new) is also handled — **POTENTIAL FINDING**: the script excludes `bun.lockb` but the actual file is `bun.lock`.

**Step 4:** If `bun.lock` is shipped when it shouldn't be, or vice versa, fix the exclude in `cpanel-package.sh`:
```bash
# Change:
--exclude='bun.lockb' \
# To:
--exclude='bun.lock' \
--exclude='bun.lockb' \
```

**Step 5:** Commit if changed; else "CP-F04 verified clean."

---

### Task 3.5: Area summary + gate + PR

**Step 1: Full frontend gate**
```bash
cd frontend && bun run lint && bun run typecheck && bun run test && bun run build
```

**Step 2: Summary** → `docs/audit-2026-06-23/frontend-summary.md`:
```markdown
# Frontend area summary — cPanel audit 2026-06-23

## Fixed
- CP-F01 (Medium): removed dead @honcho-ai/sdk + honcho-dev-memory
- CP-F04 (Low): cpanel-package.sh now excludes bun.lock (new name)

## Verified clean
- CP-F02: env split (secret not NEXT_PUBLIC_-prefixed)
- CP-F03: standalone server.js path matches cPanel Node app
```

**Step 3: Push + PR + merge**
```bash
cd ..
git add -A
git push -u origin fix/audit-2026-06-23-frontend
gh pr create --title "fix(audit-2026-06-23): frontend — dead deps, lockfile hygiene" \
  --body "$(cat docs/audit-2026-06-23/frontend-summary.md)"
gh pr merge --merge --delete-branch
git checkout master && git pull
```

---

## AREA 4 — Ops & Deploy Docs  (`fix/audit-2026-06-23-ops-docs`)

### Task 4.0: Branch
```bash
git checkout master && git pull
git checkout -b fix/audit-2026-06-23-ops-docs
```

---

### Task 4.1: FIX CP-O01 — Scan scripts target VPS, not cPanel  (Medium, docs)

**Why it matters:** `ops/scripts/config-audit.sh`, `env-validator.sh`, `mysql-health-check.sh` validate Apache/systemd/supervisor/nginx configs — none of which exist on cPanel shared hosting. The "zero findings" gate (G1) can't meaningfully use them for the cPanel target.

**Decision:** Don't rewrite the scripts (out of scope per spec). Instead, document their scope clearly and add a cPanel-specific preflight.

**Step 1: Read existing preflight**
```bash
cat ops/scripts/preflight.sh
```

**Step 2: Add a cPanel-deploy preflight section.** Either extend `preflight.sh` or create `ops/scripts/cpanel-preflight.sh`:
```bash
#!/usr/bin/env bash
# cPanel-specific preflight: validates the configs that actually matter
# for cPanel shared hosting (no SSH, no symlinks, no systemd/supervisor).
set -euo pipefail

echo "==> cPanel deploy preflight"

# 1. PUBLIC_DISK_ROOT must be set (no storage:link)
grep -q '^PUBLIC_DISK_ROOT=' backend/.env 2>/dev/null \
  || { echo "FAIL: PUBLIC_DISK_ROOT not set in backend/.env"; exit 1; }

# 2. Session/cache/queue must use database driver
for var in SESSION_DRIVER CACHE_STORE QUEUE_CONNECTION; do
  val=$(grep "^$var=" backend/.env 2>/dev/null | cut -d= -f2)
  [ "$val" = "database" ] \
    || { echo "FAIL: $var=$val (expected 'database')"; exit 1; }
done

# 3. APP_DEBUG must be false
grep -q '^APP_DEBUG=false' backend/.env \
  || { echo "FAIL: APP_DEBUG not false"; exit 1; }

# 4. APP_ENV must be production
grep -q '^APP_ENV=production' backend/.env \
  || { echo "FAIL: APP_ENV not production"; exit 1; }

# 5. No storage:link in updater
grep -q "storage:link" backend/app/Services/Updater/ReleaseInstaller.php \
  && { echo "FAIL: storage:link still in cPanel installer"; exit 1; } \
  || true

echo "==> cPanel preflight OK"
```

**Step 3: Document in `DEPLOYMENT.md`** that `config-audit.sh`/`env-validator.sh` are VPS-scoped and `cpanel-preflight.sh` is the cPanel gate.

**Step 4: Commit**
```bash
chmod +x ops/scripts/cpanel-preflight.sh
git add ops/scripts/cpanel-preflight.sh ops/DEPLOYMENT.md
git commit -m "feat(ops): add cPanel-specific preflight; document VPS scope of legacy scans

config-audit.sh/env-validator.sh validate Apache/systemd/supervisor —
none exist on cPanel shared hosting. Adds cpanel-preflight.sh as the
cPanel deploy gate and documents the distinction in DEPLOYMENT.md."
```

---

### Task 4.2: VERIFY CP-O02 — Env template documents all code-read vars  (verify, may be finding)

**Goal:** Every `env('FOO')` call in the backend has a corresponding line in `ops/cpanel.env.template`.

**Step 1: Extract all env() calls from backend**
```bash
cd backend
grep -rhoE "env\(['\"][A-Z_]+['\"]" app/ config/ bootstrap/ \
  | sed -E "s/env\(['\"]([A-Z_]+)['\"]/\1/" \
  | sort -u > /tmp/env-used.txt
wc -l /tmp/env-used.txt
```

**Step 2: Extract all keys from the template**
```bash
cd ..
grep -oE "^[A-Z_]+=" ops/cpanel.env.template | sed 's/=//' | sort -u > /tmp/env-documented.txt
wc -l /tmp/env-documented.txt
```

**Step 3: Diff**
```bash
comm -23 /tmp/env-used.txt /tmp/env-documented.txt
```
Each line is an env var the code reads but the template doesn't document. Critical ones to look for:
- `APP_VERSION` (updater uses it for version comparison)
- `TRUSTED_PROXIES` (bootstrap/app.php reads it — needed if behind cPanel proxy)
- `LOG_DAILY_DAYS` (if we added it in Task 1.2)
- `HONCHO_API_KEY` (will be moot after Task 3.1)
- Any `UPDATER_*` missing

**Step 4:** For each undocumented var, add it to `ops/cpanel.env.template` with a comment explaining its purpose and default. For example:
```env
# Application version (read by the in-app updater to compare against remote).
# Should match the VERSION file at repo root.
APP_VERSION=1.2.0

# Trusted proxy IPs (comma-separated). Set if cPanel runs the app behind a
# proxy/load balancer so TrustHosts middleware honors X-Forwarded-* headers.
# Example: 127.0.0.1,10.0.0.0/8
TRUSTED_PROXIES=
```

**Step 5: Commit**
```bash
git add ops/cpanel.env.template
git commit -m "docs(ops): document all env() vars in cPanel template

Found N code-read env vars missing from the template via diff of
env() calls vs documented keys. Each silent-misconfiguration would
have caused a runtime breakage on cPanel with no SSH to debug."
```

---

### Task 4.3: VERIFY CP-O03 — DEPLOYMENT.md vs CPANEL_DEPLOYMENT.md consistency  (verify)

**Step 1:**
```bash
# Find contradictions between the two docs
diff <(grep -E "^-|cron|PHP|Node|storage:link|PUBLIC_DISK" ops/DEPLOYMENT.md) \
     <(grep -E "^-|cron|PHP|Node|storage:link|PUBLIC_DISK" ops/CPANEL_DEPLOYMENT.md) | head -40
```

**Step 2:** Known overlap — both describe the same cPanel flow. Check for:
- Different PHP version recommendations (both say 8.3 preferred, 8.2 min — consistent)
- Different Node version (both say 22+ — consistent)
- One mentions `storage:link`, the other says don't (should be consistent: DON'T)

**Step 3:** Consolidate. Best practice: `DEPLOYMENT.md` is the entry point and points to `CPANEL_DEPLOYMENT.md` for detail. Remove duplicated prose from `DEPLOYMENT.md`, keep the pointer. Update both to reflect Task 1.2 (daily logging), Task 1.3 (no storage:link), Task 4.2 (new env vars).

**Step 4:** Commit any reconciliations:
```bash
git add ops/DEPLOYMENT.md ops/CPANEL_DEPLOYMENT.md
git commit -m "docs(ops): reconcile DEPLOYMENT.md and CPANEL_DEPLOYMENT.md

Removes duplicated cPanel prose, ensures both reflect the no-symlink /
daily-logging / new-env-var state. DEPLOYMENT.md points to
CPANEL_DEPLOYMENT.md for full detail."
```

---

### Task 4.4: VERIFY CP-O04 — Cron + queue fallback documented  (verify)

**Step 1:**
```bash
grep -A2 "cron\|queue:work\|schedule:run" ops/DEPLOYMENT.md ops/CPANEL_DEPLOYMENT.md
```

**Step 2:** Confirm both cron entries are documented:
- `* * * * * cd .../backend && php artisan schedule:run` (scheduler)
- `* * * * * cd .../backend && php artisan queue:work --stop-when-empty --tries=3 --timeout=90` (queue fallback, since no Supervisor)

**Step 3:** Confirm the PHP path note: docs say `/usr/local/bin/php` but the actual path varies by host. Add a note: "Verify with `which php` in cPanel Terminal if available, else use the path from cPanel → MultiPHP Manager."

**Step 4:** Commit if changed.

---

### Task 4.5: Area summary + PR

**Step 1: Summary** → `docs/audit-2026-06-23/ops-summary.md`

**Step 2: Push + PR + merge**
```bash
git add -A
git push -u origin fix/audit-2026-06-23-ops-docs
gh pr create --title "fix(audit-2026-06-23): ops & deploy docs — cPanel preflight, env coverage" \
  --body "$(cat docs/audit-2026-06-23/ops-summary.md)"
gh pr merge --merge --delete-branch
git checkout master && git pull
```

---

## FINAL — Release 1.2.0

### Task F.1: Bump version + changelog

**Step 1:**
```bash
echo "1.2.0" > VERSION
```

**Step 2:** Prepend to `CHANGELOG.md`:
```markdown
## [1.2.0] - 2026-06-23

### Fixed
- config: app timezone UTC → Asia/Makassar (WITA); scheduled publishes/backups now fire at correct local time
- logging: default to daily rotation (14d) to prevent disk-quota exhaustion on shared hosting
- updater: removed misleading storage:link call from cPanel installer (design uses PUBLIC_DISK_ROOT)
- packaging: cpanel-package.sh now ships composer.json/lock; release.yml forbids all .env variants
- frontend: removed dead @honcho-ai/sdk dependency (instantiated unprovisioned client at module load)
- frontend: cpanel-package.sh now excludes bun.lock (new lockfile name)

### Added
- ops: cpanel-preflight.sh — cPanel-specific deploy gate (validates no-symlink, database drivers, APP_DEBUG=false)
- docs: ops/cpanel.env.template now documents all code-read env() vars

### Verified (re-audit delta vs March scan)
- Public API rate limiting in place (throttle:public-read) — March HIGH-001 stale
- Release workflow test gate depends on both backend and frontend test jobs
- Updater manifest validation + shell-injection allowlist complete
- Filament file uploads respect PUBLIC_DISK_ROOT (no symlink needed)
- Session/cache/queue tables present; database driver on cPanel
```

**Step 3:**
```bash
git add VERSION CHANGELOG.md
git commit -m "chore(release): bump version to 1.2.0

Production-readiness re-audit complete. See CHANGELOG for the full
delta. All four areas (backend, pipeline, frontend, ops) verified
zero unresolved findings against the cPanel deploy lens."
```

---

### Task F.2: Final gate run on master

```bash
git checkout master && git pull

# Backend
cd backend
./vendor/bin/pint --test && php artisan test
cd ..

# Frontend
cd frontend && bun run lint && bun run typecheck && bun run test && bun run build
cd ..

# Secrets
bash ops/scripts/secrets-scanner.sh

# cPanel preflight (from Task 4.1)
bash ops/scripts/cpanel-preflight.sh
```
Expected: all green.

---

### Task F.3: Tag + release

**Option A — let CI build it (preferred):**
```bash
git tag v1.2.0
git push origin v1.2.0
# release.yml fires on the tag, builds + publishes the GitHub Release
```

**Option B — manual dispatch** (for a dry-run first):
```bash
gh workflow run release.yml \
  -f version=1.2.0 \
  -f draft=true \
  -f prerelease=true
# Inspect the draft release, then publish from the GitHub UI
```

---

### Task F.4: Final dry-run install of the published 1.2.0 package

Re-run the Task 2.7 dry-run against the actual published `1.2.0` tarball (download from the GitHub Release):
```bash
# Download from the release
gh release download v1.2.0 -p "web-cms-1.2.0.tar.gz" -D /tmp
STAGE=/tmp/web-cms-1.2.0-stage
rm -rf "$STAGE" && mkdir -p "$STAGE"
tar xzf /tmp/web-cms-1.2.0.tar.gz -C "$STAGE"

# Backend boots + health endpoint
cd "$STAGE/backend"
# ...same as Task 2.7 Step 2...
curl -sf http://127.0.0.1:8099/api/v1/health

# Frontend boots
cd "$STAGE/frontend"
node server.js &
curl -sfI http://127.0.0.1:3000 | head -1
```

Both must return 200. If yes → **production-ready**.

---

### Task F.5: Audit closeout doc

Create `docs/audit-2026-06-23/REPORT.md` consolidating all four area summaries + the final dry-run result. This is the deliverable artifact proving the audit reached zero findings.

```bash
git add docs/audit-2026-06-23/REPORT.md
git commit -m "docs(audit): closeout report for 2026-06-23 cPanel readiness audit"
```

---

## Risks & rollback

- **If the timezone change breaks a test** → the test likely encoded a UTC assumption; fix the test, don't revert the timezone.
- **If the dry-run install (F.4) fails** → do NOT tag publicly. Debug via the staging dir; the failure mode is exactly what G5 is designed to catch.
- **Rollback on cPanel** → use the in-app updater's rollback (`/cms/dashboard/system-updates` → rollback) which restores the pre-update backup. Documented in `DEPLOYMENT.md`.
- **If a prior audit fix regressed** → it shows up in the baseline scan (Task 1.0/2.0/3.0); re-fix on the relevant area branch.

## Out of scope (carried forward as logged follow-ups)

- N+1 query optimization (HIGH-004 from March scan) — performance, not deploy
- Accessibility WCAG audit — separate concern
- InsForge backend migration — verified the SDK doesn't break boot; actual usage is future work
- VPS deployment assets (`ops/apache`, `ops/systemd`, `ops/supervisor`) — out of cPanel scope
