# Ops Hygiene + Pagination Clamp — Implementation Plan

> **For agentic workers:** REQUIRED: Use subagent-per-task execution (recommended) or the plans skill execute mode, task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Close the P5 ops-hygiene findings from the 2026-09-19 audit — unsafe `.env` sourcing, shell-injection in a health check, drifted artifact guards between workflows, no-op `assert()` manifest verification, zero automated verification for 4.6k LOC of deploy bash — plus the P8 unbounded admin pagination clamp.

**Architecture:** Five focused fixes, each with a runnable regression test: (1) replace `source .env` with allowlisted non-executing parsing plus an injection test that *proves the old behavior was vulnerable*; (2) restore argv-array invocation in the MySQL health check; (3) extract one shared forbidden-file guard used by both release and bootstrap packaging; (4) replace PHP `assert()` manifest checks with explicit failures; (5) fix all 23 local shellcheck warnings and gate `ops/scripts` with shellcheck + the new tests in CI. P8 clamps `CaseStatisticController` pagination exactly like its peers.

**Tech Stack:** Bash 4+, ShellCheck 0.11, GitHub Actions, PHP 8.3 (Laravel 12, PHPUnit 11).

**Sources:** Audit 2026-09-19 (P5 deep-dive: env sourcing, shellcheck gap, argv injection, guard drift, assert no-op; P8 pagination).

## Global Constraints

- No new runtime dependencies. CI uses tools preinstalled on `ubuntu-latest` (`shellcheck`, `zip`/`unzip`, `php`).
- Local environment notes: `php` may not be on PATH (use `/opt/homebrew/bin/php`); `shellcheck` is installed locally (0.11.0); `bash -n` currently passes on all `ops/scripts/*.sh`.
- This plan branches from `master` as `feature/ops-hygiene-2026-09-19`. Branches `feature/remediation-2026-09-19` and `feature/updater-coverage-2026-09-19` are unmerged and independent — do not touch them.
- Never run `php artisan optimize:clear`. Conventional commits; stage specific files only.
- Keep scripts POSIX-bash clean for the repo's target (macOS + Ubuntu): no bash-4-only features.

## Pre-flight facts (verified 2026-09-19)

- `env-validator.sh` loads config via `set -a; source "${ENV_FILE}"; set +a` (lines ~148-152); every later check reads bare `${VAR:-}` — sourcing is load-bearing. CLI: `-e/--env-file FILE`, `-q`, `-o FILE`; exit 0/1/2.
- `mysql-health-check.sh:204` runs `bash -c "echo 'SELECT 1' | mysql -h${DB_HOST} -P${DB_PORT} -u${DB_USER} ..."`; the file already has an argv-array pattern (`mysql_exec()`, lines 159-172).
- Release guard regex is comprehensive (`release.yml:328-332`); bootstrap guard (`build-bootstrap.yml:202`) is `\.env$|id_rsa|\.key$|\.pem$`. Bootstrap rsync already excludes `tests/`, `.env*`, storage internals, phpunit (lines 135-153) — the stronger shared guard is compatible.
- `build-bootstrap.yml:180-187` verifies the manifest with PHP `assert()` — compiled out under `zend.assertions=-1` (setup-php default = production ini; no override present).
- ShellCheck baseline `-S warning`: 23 findings across 7 files — SC2155 ×14, SC2034 ×6, SC2046 ×2, SC1090 ×1 (the SC1090 is the `.env` source line and disappears with fix 1).
- P8: `CaseStatisticController.php:44` — `paginate((int) $request->input('per_page', 15))`, no cap. Peers clamp: `PostController.php:39-41` (`min(max($request->integer('per_page'), 1), 100)`). No CaseStatistic controller test exists; `PageCrudTest.php:34` is the naming/style precedent.
- `zipinfo`/`unzip -Z1` available locally and on `ubuntu-latest`.

## File Structure

- Create: `ops/scripts/check-artifact-forbidden.sh` — shared forbidden-file guard (tar.gz + zip).
- Create: `ops/scripts/env-validator-injection.test.sh` — proves `.env` contents never execute.
- Create: `ops/scripts/check-artifact-forbidden.test.sh` — synthetic clean/dirty archive tests.
- Modify: `ops/scripts/env-validator.sh` — safe allowlisted parsing.
- Modify: `ops/scripts/mysql-health-check.sh` — argv fix.
- Modify: `.github/workflows/release.yml` — call shared guard.
- Modify: `.github/workflows/build-bootstrap.yml` — call shared guard; explicit manifest checks.
- Modify: `.github/workflows/backend.yml` — shellcheck + ops-test CI step.
- Modify: `backend/app/Http/Controllers/Api/V1/Admin/CaseStatisticController.php` — pagination clamp.
- Create: `backend/tests/Feature/Api/V1/Admin/CaseStatisticCrudTest.php` — clamp regression test.

---

### Task 0: Branch + baseline

- [x] **Step 1: Create the branch**

```bash
cd /Users/macbook/Developer/php/web-cms
git checkout master
git checkout -b feature/ops-hygiene-2026-09-19
git branch --show-current   # expected: feature/ops-hygiene-2026-09-19
```

- [x] **Step 2: Record the shellcheck baseline**

```bash
shellcheck -S warning ops/scripts/*.sh 2>&1 | grep -cE '^In .* line ' || true   # expected: 23
```

---

### Task 1: Safe `.env` parsing (env-validator)

**Files:**
- Create: `ops/scripts/env-validator-injection.test.sh`
- Modify: `ops/scripts/env-validator.sh` (sourcing block ~148-152; add `load_env_file` before the "Validation Functions" section)

**Interfaces:**
- Produces: `load_env_file <file> <KEY>...` — sets and exports each allowlisted key from `KEY=VALUE` lines, strips matching surrounding quotes, never expands or executes values.

- [x] **Step 1: Write the failing injection test**

Create `ops/scripts/env-validator-injection.test.sh`:

```bash
#!/usr/bin/env bash
# Proves env-validator.sh never executes .env contents.
# With the old `source`-based loader this test FAILS (the payload runs).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VALIDATOR="${SCRIPT_DIR}/env-validator.sh"

TMP="$(mktemp -d)"
trap 'rm -rf "${TMP}"' EXIT
MARKER="${TMP}/pwned"

cat > "${TMP}/.env" <<'EOF'
APP_NAME=Test App
APP_ENV=production
APP_KEY=base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=
APP_URL=https://example.test
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=test
DB_USERNAME=test
EOF
# Literal command-substitution payload — printf keeps it unexpanded.
printf 'DB_PASSWORD="$(touch %s)"\n' "${MARKER}" >> "${TMP}/.env"

"${VALIDATOR}" -e "${TMP}/.env" -q -o "${TMP}/report.json" || true

if [[ -e "${MARKER}" ]]; then
    echo "FAIL: .env contents were executed (marker created at ${MARKER})" >&2
    exit 1
fi

grep -q 'required_var' "${TMP}/report.json"

echo "env-validator injection test OK"
```

- [x] **Step 2: Run it to prove the vulnerability exists**

Run: `bash ops/scripts/env-validator-injection.test.sh`
Expected: **FAIL** — `FAIL: .env contents were executed`.

- [x] **Step 3: Replace the sourcing block**

In `ops/scripts/env-validator.sh`, replace:

```bash
    # Source the environment file
    set -a
    # shellcheck disable=SC1090
    source "${ENV_FILE}" 2>/dev/null || true
    set +a
```

with:

```bash
    # Load allowlisted variables WITHOUT executing the file (see load_env_file).
    load_env_file "${ENV_FILE}" \
        APP_NAME APP_ENV APP_KEY APP_URL APP_DEBUG APP_DEBUG_LEVEL \
        DB_HOST DB_PORT DB_DATABASE DB_USERNAME DB_PASSWORD \
        MAIL_MAILER MAIL_HOST MAIL_PORT MAIL_ENCRYPTION \
        CACHE_DRIVER CACHE_PREFIX CACHE_STORE \
        SESSION_DRIVER SESSION_LIFETIME QUEUE_CONNECTION \
        REDIS_HOST CORS_ALLOWED_ORIGINS ADMIN_PATH
```

- [x] **Step 4: Add the loader function**

Immediately before the `# Validation Functions` section banner, insert:

```bash
#------------------------------------------------------------------------------
# Load allowlisted KEY=VALUE pairs from the env file WITHOUT executing it.
# Quotes are stripped; values are never shell-expanded.
#------------------------------------------------------------------------------
load_env_file() {
    local file="$1"
    shift
    local key raw value

    for key in "$@"; do
        raw="$(grep -E "^[[:space:]]*${key}=" "${file}" 2>/dev/null | tail -n 1 || true)"
        value="${raw#*=}"

        if [[ "${value}" == \"*\" ]]; then
            value="${value:1:${#value}-2}"
        elif [[ "${value}" == \'*\' ]]; then
            value="${value:1:${#value}-2}"
        fi

        printf -v "${key}" '%s' "${value}"
        export "${key}"
    done
}
```

- [x] **Step 5: Run the test green + smoke the validator**

```bash
bash ops/scripts/env-validator-injection.test.sh      # expected: OK
bash -n ops/scripts/env-validator.sh
shellcheck -S warning ops/scripts/env-validator.sh     # SC1090 must be gone; other findings fixed in Task 5
```

- [x] **Step 6: Commit**

```bash
git add ops/scripts/env-validator.sh ops/scripts/env-validator-injection.test.sh
git commit -m "fix(ops): parse .env allowlist without executing file contents"
```

---

### Task 2: MySQL health-check argv fix

**Files:**
- Modify: `ops/scripts/mysql-health-check.sh:204`

- [x] **Step 1: Apply the argv fix**

Replace:

```bash
    if MYSQL_PWD="${DB_PASS:-}" timeout "${timeout}" bash -c "echo 'SELECT 1' | mysql -h${DB_HOST} -P${DB_PORT} -u${DB_USER} --silent --skip-column-names" &>/dev/null; then
```

with:

```bash
    if MYSQL_PWD="${DB_PASS:-}" timeout "${timeout}" mysql "-h${DB_HOST}" "-P${DB_PORT}" "-u${DB_USER}" --silent --skip-column-names --execute='SELECT 1' &>/dev/null; then
```

- [x] **Step 2: Verify**

```bash
bash -n ops/scripts/mysql-health-check.sh
grep -n 'bash -c' ops/scripts/mysql-health-check.sh || echo "no bash -c remaining"
shellcheck -S warning ops/scripts/mysql-health-check.sh
```

Expected: syntax OK; no `bash -c`; shellcheck findings limited to the pre-existing baseline (fixed in Task 5).

- [x] **Step 3: Commit**

```bash
git add ops/scripts/mysql-health-check.sh
git commit -m "fix(ops): invoke mysql via argv array, not bash -c interpolation"
```

---

### Task 3: Shared forbidden-file guard

**Files:**
- Create: `ops/scripts/check-artifact-forbidden.sh`
- Create: `ops/scripts/check-artifact-forbidden.test.sh`
- Modify: `.github/workflows/release.yml:327-332`
- Modify: `.github/workflows/build-bootstrap.yml:201-205`

**Interfaces:**
- Produces: `check-artifact-forbidden.sh <archive.(tar.gz|zip)>` — exit 0 clean / 1 forbidden found / 2 unsupported.

- [x] **Step 1: Create the guard**

Create `ops/scripts/check-artifact-forbidden.sh`:

```bash
#!/usr/bin/env bash
# Shared forbidden-file guard for release + bootstrap artifacts.
# Usage: check-artifact-forbidden.sh <archive.tar.gz|archive.zip>
set -euo pipefail

archive="${1:?usage: check-artifact-forbidden.sh <archive.tar.gz|archive.zip>}"

forbidden='(^|/)\.env$|(^|/)\.env\.[^/]+$|(^|/)\.envrc$|(^|/)\.git/|(^|/)\.ssh/|(^|/)storage/app/(private|updates|backups|testing)/|(^|/)storage/framework/testing/|(^|/)storage/logs/[^/]*\.log$|(^|/)tests/|(^|/)[^/]+\.pem$|(^|/)[^/]+\.key$|(^|/)id_rsa(\.pub)?$|(^|/)phpunit\.xml(\.dist)?$|(^|/)\.phpunit\.cache/'

case "${archive}" in
    *.tar.gz) listing="$(tar tzf "${archive}")" ;;
    *.zip)    listing="$(unzip -Z1 "${archive}")" ;;
    *) echo "Unsupported archive type: ${archive}" >&2; exit 2 ;;
esac

if printf '%s\n' "${listing}" | grep -vE '(^|/)\.env\.example$' | grep -E "${forbidden}"; then
    echo "Forbidden files found in $(basename "${archive}")" >&2
    exit 1
fi

echo "Forbidden-file check OK: $(basename "${archive}")"
```

- [x] **Step 2: Create the guard's synthetic test**

Create `ops/scripts/check-artifact-forbidden.test.sh`:

```bash
#!/usr/bin/env bash
# Synthetic archive tests for check-artifact-forbidden.sh.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
GUARD="${SCRIPT_DIR}/check-artifact-forbidden.sh"

TMP="$(mktemp -d)"
trap 'rm -rf "${TMP}"' EXIT

mkdir -p "${TMP}/clean/app"
echo x > "${TMP}/clean/app/index.php"
echo x > "${TMP}/clean/.env.example"
( cd "${TMP}/clean" && tar czf "${TMP}/clean.tar.gz" . && zip -qr "${TMP}/clean.zip" . )
bash "${GUARD}" "${TMP}/clean.tar.gz"
bash "${GUARD}" "${TMP}/clean.zip"

mkdir -p "${TMP}/dirty/app"
echo x > "${TMP}/dirty/app/index.php"
echo secret > "${TMP}/dirty/.env.local"
( cd "${TMP}/dirty" && tar czf "${TMP}/dirty.tar.gz" . && zip -qr "${TMP}/dirty.zip" . )
if bash "${GUARD}" "${TMP}/dirty.tar.gz"; then echo "FAIL: dirty tar.gz passed" >&2; exit 1; fi
if bash "${GUARD}" "${TMP}/dirty.zip"; then echo "FAIL: dirty zip passed" >&2; exit 1; fi

echo "check-artifact-forbidden tests OK"
```

- [x] **Step 3: Run the test**

Run: `bash ops/scripts/check-artifact-forbidden.test.sh`
Expected: `check-artifact-forbidden tests OK`.

- [x] **Step 4: Wire the release workflow**

In `.github/workflows/release.yml`, replace:

```yaml
          # Forbidden-file safety net
          forbidden='(^|/)\.env$|(^|/)\.env\.[^/]+$|(^|/)\.envrc$|(^|/)\.git/|(^|/)\.ssh/|(^|/)storage/app/(private|updates|backups|testing)/|(^|/)storage/framework/testing/|(^|/)storage/logs/[^/]*\.log$|(^|/)tests/|(^|/)[^/]+\.pem$|(^|/)[^/]+\.key$|(^|/)id_rsa(\.pub)?$|(^|/)phpunit\.xml(\.dist)?$|(^|/)\.phpunit\.cache/'
          if tar tzf "$PACKAGE" | grep -vE '(^|/)\.env\.example$' | grep -E "$forbidden"; then
            echo "Forbidden files found in package" >&2
            exit 1
          fi
```

with:

```yaml
          # Forbidden-file safety net (shared with the bootstrap workflow)
          bash ops/scripts/check-artifact-forbidden.sh "$PACKAGE"
```

- [x] **Step 5: Wire the bootstrap workflow**

In `.github/workflows/build-bootstrap.yml`, replace:

```yaml
          # Verify NO secrets leaked
          if unzip -l "/tmp/${PACKAGE_NAME}.zip" | grep -E '\.env$|id_rsa|\.key$|\.pem$'; then
            echo "::error::Forbidden secret files found in package"
            exit 1
          fi
```

with:

```yaml
          # Verify NO forbidden files (shared guard: same policy as releases)
          bash ops/scripts/check-artifact-forbidden.sh "/tmp/${PACKAGE_NAME}.zip"
```

- [x] **Step 6: Validate YAML + commit**

```bash
ruby -ryaml -e 'YAML.load_file(".github/workflows/release.yml"); YAML.load_file(".github/workflows/build-bootstrap.yml"); puts "YAML OK"'
git add ops/scripts/check-artifact-forbidden.sh ops/scripts/check-artifact-forbidden.test.sh .github/workflows/release.yml .github/workflows/build-bootstrap.yml
git commit -m "fix(ci): one shared forbidden-file guard for release and bootstrap artifacts"
```

---

### Task 4: Explicit manifest verification (no assert())

**Files:**
- Modify: `.github/workflows/build-bootstrap.yml:180-187`

- [x] **Step 1: Replace the assert block**

Replace:

```yaml
          php -r '
            $m = json_decode(file_get_contents("/tmp/extracted-manifest.json"), true, flags: JSON_THROW_ON_ERROR);
            assert($m["package_kind"] === "backend-bootstrap");
            assert($m["bootstrap_protocol"] === 1);
            assert(strlen($m["package_commit"]) === 40);
            assert(count($m["file_inventory"]) > 0);
            echo "Manifest verified: " . count($m["file_inventory"]) . " files\n";
          '
```

with:

```yaml
          php -r '
            $m = json_decode(file_get_contents("/tmp/extracted-manifest.json"), true, flags: JSON_THROW_ON_ERROR);
            $fail = static function (string $message): never {
                fwrite(STDERR, "::error::Manifest invalid: ".$message."\n");
                exit(1);
            };
            if (($m["package_kind"] ?? null) !== "backend-bootstrap") { $fail("wrong package_kind"); }
            if (($m["bootstrap_protocol"] ?? null) !== 1) { $fail("wrong bootstrap_protocol"); }
            if (! is_string($m["package_commit"] ?? null) || strlen($m["package_commit"]) !== 40) { $fail("invalid package_commit"); }
            if (! is_array($m["file_inventory"] ?? null) || count($m["file_inventory"]) === 0) { $fail("empty file_inventory"); }
            echo "Manifest verified: ".count($m["file_inventory"])." files\n";
          '
```

- [x] **Step 2: Verify with fixtures**

Run the *exact* validation block from Step 1 (not a trimmed copy) against one
good fixture and one bad fixture per field, so all four checks are exercised:

```bash
cd /Users/macbook/Developer/php/web-cms
TMPDIR_OPS=/private/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/opencode
VALIDATE='
$m = json_decode(file_get_contents($argv[1]), true, flags: JSON_THROW_ON_ERROR);
$fail = static function (string $message): never { fwrite(STDERR, $message."\n"); exit(1); };
if (($m["package_kind"] ?? null) !== "backend-bootstrap") { $fail("wrong package_kind"); }
if (($m["bootstrap_protocol"] ?? null) !== 1) { $fail("wrong bootstrap_protocol"); }
if (! is_string($m["package_commit"] ?? null) || strlen($m["package_commit"]) !== 40) { $fail("invalid package_commit"); }
if (! is_array($m["file_inventory"] ?? null) || count($m["file_inventory"]) === 0) { $fail("empty file_inventory"); }
echo "Manifest verified: ".count($m["file_inventory"])." files\n";'
COMMIT=$(printf 'a%.0s' $(seq 1 40))

GOOD="${TMPDIR_OPS}/manifest-good.json"
BAD_KIND="${TMPDIR_OPS}/manifest-bad-kind.json"
BAD_PROTOCOL="${TMPDIR_OPS}/manifest-bad-protocol.json"
BAD_COMMIT="${TMPDIR_OPS}/manifest-bad-commit.json"
BAD_INVENTORY="${TMPDIR_OPS}/manifest-bad-inventory.json"

printf '{"package_kind":"backend-bootstrap","bootstrap_protocol":1,"package_commit":"%s","file_inventory":["x"]}' "${COMMIT}" > "${GOOD}"
printf '{"package_kind":"wrong","bootstrap_protocol":1,"package_commit":"%s","file_inventory":["x"]}' "${COMMIT}" > "${BAD_KIND}"
printf '{"package_kind":"backend-bootstrap","bootstrap_protocol":2,"package_commit":"%s","file_inventory":["x"]}' "${COMMIT}" > "${BAD_PROTOCOL}"
printf '{"package_kind":"backend-bootstrap","bootstrap_protocol":1,"package_commit":"tooshort","file_inventory":["x"]}' > "${BAD_COMMIT}"
printf '{"package_kind":"backend-bootstrap","bootstrap_protocol":1,"package_commit":"%s","file_inventory":[]}' "${COMMIT}" > "${BAD_INVENTORY}"

/opt/homebrew/bin/php -r "${VALIDATE}" "${GOOD}"; echo "good exit=$?"
/opt/homebrew/bin/php -r "${VALIDATE}" "${BAD_KIND}"; echo "bad-kind exit=$?"
/opt/homebrew/bin/php -r "${VALIDATE}" "${BAD_PROTOCOL}"; echo "bad-protocol exit=$?"
/opt/homebrew/bin/php -r "${VALIDATE}" "${BAD_COMMIT}"; echo "bad-commit exit=$?"
/opt/homebrew/bin/php -r "${VALIDATE}" "${BAD_INVENTORY}"; echo "bad-inventory exit=$?"
```

Expected: `Manifest verified: 1 files` + `good exit=0`; each bad fixture prints
its matching `$fail` message (`wrong package_kind` / `wrong bootstrap_protocol`
/ `invalid package_commit` / `empty file_inventory`) and exits 1.

- [x] **Step 3: Validate YAML + commit**

```bash
ruby -ryaml -e 'YAML.load_file(".github/workflows/build-bootstrap.yml"); puts "YAML OK"'
git add .github/workflows/build-bootstrap.yml
git commit -m "fix(ci): manifest checks fail explicitly instead of no-op assert()"
```

---

### Task 5: ShellCheck zero-warnings + ops CI gate

**Files:**
- Modify: all `ops/scripts/*.sh` with findings
- Modify: `.github/workflows/backend.yml` (add step after `PHPStan baseline ratchet`, with `working-directory: .` since the job default cwd is `backend/`)

- [x] **Step 1: List the findings**

Run: `shellcheck -S warning -f gcc ops/scripts/*.sh | grep -E '^[^ ]+\.sh:'`
Expected: 23 findings minus the SC1090 already removed in Task 1 → 22 remaining.

- [x] **Step 2: Fix each finding**

Recipes:
- **SC2155** (`readonly X="$(cmd)"` / `local x="$(cmd)"`): split — assign first, then mark readonly / declare local:
  ```bash
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  readonly SCRIPT_DIR
  ```
- **SC2034** (unused variable): remove it, or if intentionally kept (color/API constants), annotate: `# shellcheck disable=SC2034  # kept for output consistency`. Never leave an unexplained disable.
- **SC2046** (unquoted `$( )`): quote it.

Re-run after each file; iterate until:

```bash
shellcheck -S warning ops/scripts/*.sh; echo "exit=$?"   # expected: no output, exit=0
```

- [x] **Step 3: Run the ops test scripts + syntax check**

```bash
for f in ops/scripts/*.sh; do bash -n "$f" || exit 1; done
bash ops/scripts/env-validator-injection.test.sh
bash ops/scripts/check-artifact-forbidden.test.sh
```

Expected: all OK. `bash -n ops/scripts/*.sh` only checks the first glob match
(bash parses the remaining paths as script arguments, not additional files
to syntax-check) — loop over the glob so every script is actually validated.

- [x] **Step 4: Add the CI gate**

In `.github/workflows/backend.yml`, after the `PHPStan baseline ratchet` step, insert:

```yaml
      - name: Ops scripts — shellcheck + regression tests
        # ops/ runs against production during deploys and ships in release
        # packages; lint it like code and run its test scripts.
        # Job default cwd is backend/; ops/ lives at the repo root.
        working-directory: .
        run: |
          shellcheck -S warning ops/scripts/*.sh
          bash ops/scripts/env-validator-injection.test.sh
          bash ops/scripts/check-artifact-forbidden.test.sh
```

The job sets `defaults.run.working-directory: backend`, so `run:` blocks
execute from `backend/` unless overridden — without `working-directory: .`
this step fails with "No such file" for every `ops/scripts/*.sh` reference.

- [x] **Step 5: Validate YAML + commit**

```bash
ruby -ryaml -e 'YAML.load_file(".github/workflows/backend.yml"); puts "YAML OK"'
git add .github/workflows/backend.yml ops/scripts/
git commit -m "chore(ops): shellcheck clean + CI lint/test gate for ops scripts"
```

---

### Task 6: P8 — pagination clamp (CaseStatistic)

**Files:**
- Test: `backend/tests/Feature/Api/V1/Admin/CaseStatisticCrudTest.php` (create)
- Modify: `backend/app/Http/Controllers/Api/V1/Admin/CaseStatisticController.php:44`

- [x] **Step 1: Write the failing test**

Create `backend/tests/Feature/Api/V1/Admin/CaseStatisticCrudTest.php`:

```php
<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Admin;

use App\Models\CaseStatistic;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CaseStatisticCrudTest extends TestCase
{
    use RefreshDatabase;

    protected function adminIt(): User
    {
        return User::factory()->create(['role' => 'admin_it']);
    }

    public function test_list_clamps_per_page_to_100(): void
    {
        $admin = $this->adminIt();
        CaseStatistic::factory()->count(3)->create();

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/case-statistics?per_page=500')
            ->assertOk()
            ->assertJsonPath('meta.per_page', 100);

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/case-statistics?per_page=0')
            ->assertOk()
            ->assertJsonPath('meta.per_page', 1);

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/case-statistics')
            ->assertOk()
            ->assertJsonPath('meta.per_page', 15);
    }
}
```

- [x] **Step 2: Run it to verify it fails**

Run: `cd backend && /opt/homebrew/bin/php artisan test --filter=CaseStatisticCrudTest`
Expected: **FAIL** — `meta.per_page` is 500, not 100.

- [x] **Step 3: Apply the clamp (mirror PostController)**

In `CaseStatisticController.php`, replace:

```php
        $paginated = $query->paginate((int) $request->input('per_page', 15));
```

with:

```php
        $perPage = $request->filled('per_page')
            ? min(max($request->integer('per_page'), 1), 100)
            : 15;

        $paginated = $query->paginate($perPage);
```

- [x] **Step 4: Run to verify it passes + style**

```bash
cd backend
/opt/homebrew/bin/php artisan test --filter=CaseStatisticCrudTest
/opt/homebrew/bin/php vendor/bin/pint app/Http/Controllers/Api/V1/Admin/CaseStatisticController.php tests/Feature/Api/V1/Admin/CaseStatisticCrudTest.php
```

- [x] **Step 5: Commit**

```bash
cd /Users/macbook/Developer/php/web-cms
git add backend/app/Http/Controllers/Api/V1/Admin/CaseStatisticController.php backend/tests/Feature/Api/V1/Admin/CaseStatisticCrudTest.php
git commit -m "fix(api): clamp case-statistics per_page to 1..100 (peers already clamp)"
```

---

### Task 7: Full verification + archive

- [x] **Step 1: Full backend gate + static analysis**

```bash
cd backend
export PATH="/opt/homebrew/bin:$PATH"
composer test
/opt/homebrew/bin/php -d memory_limit=1G vendor/bin/phpstan analyse --no-progress
```

Expected: suite PASS (master baseline 1024 + 1 new test); PHPStan `[OK] No errors`.

- [x] **Step 2: Ops gates one more time**

```bash
cd /Users/macbook/Developer/php/web-cms
shellcheck -S warning ops/scripts/*.sh && echo "shellcheck clean"
bash ops/scripts/env-validator-injection.test.sh
bash ops/scripts/check-artifact-forbidden.test.sh
ruby -ryaml -e 'YAML.load_file(".github/workflows/backend.yml"); YAML.load_file(".github/workflows/release.yml"); YAML.load_file(".github/workflows/build-bootstrap.yml"); puts "YAML OK"'
```

- [x] **Step 3: Archive the plan**

```bash
ops/scripts/archive-plan.sh plan-ops-hygiene-2026-09-19.md
git status --short
git commit -m "docs: archive completed ops hygiene plan"
```

## Out of scope (deferred)

- **Signing-key pair validation / release rollout** — owned by `plan-remediation-2026-09-19` (needs the operator variable).
- **Updater coverage floor pinning** — owned by `plan-updater-coverage-2026-09-19` (needs one CI run).
- **P2 admin UI extraction, P3 wire-type conformance, P6 updater seams** — separate plans.
- The `phpstan-baseline.neon` count cap (`backend.yml:140-147`) remains upper-bound-only; hardening it is a one-line follow-up if desired.

## Self-review

- **Coverage:** every P5 deep-dive item has a task: `.env` execution (T1, with a test that proves the old code was vulnerable), `bash -c` injection (T2), guard drift (T3, shared script + synthetic tests + both workflows), `assert()` no-op (T4, fixture-verified), no verification for ops bash (T5, shellcheck zero + CI gate running both test scripts); P8 has T6 with a strict `meta.per_page` assertion (stronger than the existing PageCrudTest precedent). Full gates + archive in T7.
- **Placeholders:** none — exact code, commands, expected outputs. Task 5's per-finding fixes are mechanical and specified per SC code; the iteration target (empty shellcheck output, exit 0) is concrete.
- **Type consistency:** guard interface (`<archive>` → exit 0/1/2) identical in script, test, and both workflow call sites; `load_env_file` signature matches its call; `assertJsonPath('meta.per_page', 100)` matches Laravel paginator output (int).
