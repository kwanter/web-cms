# Security Remediation Implementation Plan

> **For agentic workers:** REQUIRED: use subagent-per-task execution (delegation rules) or the `plans` skill execute mode, task by task. Steps use checkbox (`- [ ]`) syntax. Do not start Task 9 (history purge) without explicit user approval.

## Implementation Status (2026-11-20)

- Tasks 0, 1, 3, 4, 5, 6, 7, 8: done on `feature/security-remediation-2026-11-20`, gates green (see `docs/audit-2026-11-20/security-remediation.md`).
- Task 2: runbook written at `ops/SECURITY-ROTATION-2026-11-20.md`; execution is operator-only.
- Task 9: not started, gated on explicit approval and a mirror backup.
- Verification deviations from the written steps: PHPStan needs `--memory-limit=2G` on this host; `build:validation` ran with the documented validation-only env; review found the staged-gate and mode-validation gaps, fixed in `1d135882`.

**Goal:** Close every finding from the 2026-11-20 security audit without regressing the existing auth, signature, sanitizer and updater contracts.

**Architecture:** Six code/config changes (secret hygiene, dependency patch, packaging deny rule, purifier environment gate, query-bound legacy signature, indexed PDF access), one operational rotation runbook, one gated git-history purge. Each task is independently testable and commit-able; Task 9 is manual and irreversible.

**Tech Stack:** Laravel 12 / PHP 8.3+ (PHPUnit 11, Pint, Larastan), Next.js 16 / React 19 (Vitest, tsc), bash packaging scripts, GitHub Actions, Sanctum, HTMLPurifier.

## Global Constraints

- Audit source: `~/security-audit-skill/web-cms/run-5/` (`REPORT.md`, `findings.json`).
- Never commit real secret values into this plan, tests, fixtures or commit messages. Use `testapikey`-style placeholders only.
- TDD: every behavioral change starts with a failing test at a public seam.
- No `@ts-ignore`, `eslint-disable`, `# noqa`, `.skip`, or removed assertions (CONSTRAINTS floor-guard).
- Work on `feature/security-remediation-2026-11-20`; never commit to `main`. Parallel plans do not self-merge.
- Backend checks: `cd backend && ./vendor/bin/pint && ./vendor/bin/phpstan analyse && php artisan test`.
- Frontend checks: `cd frontend && npm run typecheck && npm run lint && npm run test && npm run check:client-boundary && npm run check:isr-manifest`.
- Release-oriented frontend check: `npm run build:validation` (CI gate). Do not set `CI_ALLOW_EMPTY_CMS_PRERENDER=1` outside validation CI.
- Task 2 and Task 9 touch real credentials and git history. Run them only with the operator present.
- Keep `ops/SIPP-PUSH.md`, `ops/ENVIRONMENT.md` and `docs/INDEX.md` in sync when a task changes their facts.

## Finding Coverage

| Finding | Severity | Task |
|---|---|---|
| `vcs.secret-material.tracked-sql-dump` | High | 1, 2, 9 |
| `secrets.provider-keys.liveness` (needs validation) | - | 2 |
| `ops.storage.htaccess-enforcement` (needs validation) | - | 4 |
| `frontend.nextjs.16.4.3-advisory-bundle` | Low | 3 |
| `api.legacy-signature.unbound-query-and-replay` | Low | 6 |
| `storage.pdf.unauthenticated-corpus-scan` | Low | 7 |
| `cms.purifier.iframe-localhost-production` | Info | 5 |
| `frontend.csp.unsafe-inline-script-src` | Info | Out of scope: separate plan per ADR-004 |

## File Map

| File | Responsibility |
|---|---|
| `.gitignore` | Ignore every dump name pattern, permanently |
| `ops/scripts/check-tracked-secrets.sh` | Create: dependency-free tracked-file secret gate with `--self-test` |
| `.githooks/pre-commit` | Modify: run the gate on staged files |
| `.github/workflows/backend.yml` | Modify: run the gate on every push/PR |
| `ops/SECURITY-ROTATION-2026-11-20.md` | Create: rotation and revocation runbook with verification evidence |
| `frontend/package.json`, `frontend/package-lock.json` | Modify: `next` 16.4.6 |
| `ops/bootstrap/storage-htaccess.txt` | Create: deny-all rule for the public storage tree |
| `ops/scripts/cpanel-package.sh` | Modify: install and assert the storage deny rule |
| `backend/tests/Unit/Ops/StorageHtaccessTemplateTest.php` | Create: template and wiring regression test |
| `backend/app/Support/Content/IframeAllowlist.php` | Create: environment-aware iframe host policy |
| `backend/config/purifier.php` | Modify: use the new policy class |
| `backend/tests/Unit/Support/Content/IframeAllowlistTest.php` | Create: production vs local matrix |
| `backend/app/Http/Middleware/ValidateApiSignature.php` | Modify: canonical query binding with `off/dual/on` mode |
| `backend/config/app.php` | Modify: `legacy_signature_query_binding` |
| `frontend/src/lib/cms-transport.ts` | Modify: sign canonical query for the runtime credential |
| `backend/tests/Concerns/SignsApiRequests.php` | Modify: bound and unbound signing helpers |
| `backend/tests/Feature/Middleware/ValidateApiSignatureQueryBindingTest.php` | Create: mode matrix |
| `frontend/src/lib/cms-transport.query-binding.test.ts` | Create: runtime canonical string |
| `backend/database/migrations/2026_11_20_000001_create_post_pdf_references_table.php` | Create: reference index |
| `backend/app/Models/PostPdfReference.php` | Create: index model |
| `backend/app/Support/Media/PdfReferenceIndexer.php` | Create: extract anchors from post content |
| `backend/app/Observers/PostPdfReferenceObserver.php` | Create: keep index in sync on save/delete/publish |
| `backend/app/Support/Media/PdfPublicationAccess.php` | Modify: indexed lookup with a safe backfill fallback |
| `backend/app/Console/Commands/IndexPdfReferences.php` | Create: backfill command |
| `backend/tests/Unit/Support/Media/PdfReferenceIndexerTest.php` | Create: extraction rules |
| `backend/tests/Feature/Media/PdfReferenceIndexTest.php` | Create: observer sync and access decisions |
| `docs/audit-2026-11-20/security-remediation.md` | Create: what changed, evidence, residual risk |
| `docs/INDEX.md` | Modify: link the new audit record |

## Delegation Strategy

| Task | Subagent | Why |
|---|---|---|
| 1 | `tester` for the gate script self-test, inline for git and workflow edits | Shell regression needs an independent author |
| 2 | `documenter` | Operator runbook, checklists, evidence table |
| 3 | `tester` (verify gates), inline for the manifest bump | Mechanical |
| 4 | `tester` | Packaging assertions and static regression test |
| 5 | `tester` | Environment matrix test |
| 6 | `tester` | Dual-mode signature matrix across PHP and TS |
| 7 | `tester` | Indexer and observer tests; inline implementation |
| 8 | `reviewer`, `documenter` | Diff audit against standards, audit record |
| 9 | none: operator only | Irreversible history rewrite |

Run tasks sequentially. Tasks 6 and 7 both extend the backend feature suite, so a failure is easier to bisect when only one task's commit sits between green runs.

---

### Task 0: Branch and baseline

**Files:** none.

- [ ] **Step 1: Create the branch**

```bash
cd /Users/macbook/Developer/php/web-cms
git checkout -b feature/security-remediation-2026-11-20
```

- [ ] **Step 2: Record a green baseline before touching anything**

```bash
cd backend && composer test 2>&1 | tail -20
cd ../frontend && npm run typecheck && npm run test 2>&1 | tail -20
```

Expected: backend suite green, frontend typecheck and Vitest green. If not green, stop and record the pre-existing failures in the plan before continuing.

- [ ] **Step 3: Confirm the audit facts still hold**

```bash
git ls-files --error-unmatch database-updated.sql
grep -n '"next"' frontend/package.json
grep -n "RUNTIME_MAX_AGE_SECONDS" backend/app/Http/Middleware/ValidateApiSignature.php
```

Expected: file tracked, `16.4.3`, `300`.

---

### Task 1: Stop the leak surface (untrack, ignore, gate)

**Files:**
- Modify: `.gitignore`
- Create: `ops/scripts/check-tracked-secrets.sh`
- Modify: `.githooks/pre-commit`
- Modify: `.github/workflows/backend.yml`
- Test: `ops/scripts/check-tracked-secrets.sh --self-test`

**Interfaces:**
- Produces: `check-tracked-secrets.sh [--staged|--self-test]`, exit 0 clean, exit 1 on a tracked credential-bearing file. Uses only `git`, `grep`, `awk`, `mktemp`.

- [ ] **Step 1: Untrack the dump and extend the ignore list**

```bash
git rm --cached database-updated.sql
```

In `.gitignore`, under the existing `/cms-export.sql` block, add:

```gitignore
# Any populated database dump. The 2026-11-20 audit found one tracked at the
# repo root with bcrypt hashes and provider API keys; treat every dump name
# as credential-bearing by default.
database-updated.sql
database-updated*.sql
*.sql.dump
*.dump.sql
```

Keep `/cms-export.sql` and `/dist/` as-is. Do not delete the working-tree file yet; Task 9 removes local copies after the history purge.

- [ ] **Step 2: Write the failing gate test (self-test mode)**

Create `ops/scripts/check-tracked-secrets.sh`:

```bash
#!/usr/bin/env bash
# Tracked-file secret gate. Fails when a .sql file outside the reviewed
# schema directories carries credential-shaped material, or when a known
# dump filename is tracked.
#
# Usage:
#   check-tracked-secrets.sh            # scan tracked files
#   check-tracked-secrets.sh --staged   # scan staged files only
#   check-tracked-secrets.sh --self-test
#
# Bash 3.2 compatible: macOS ships 3.2, so no mapfile and no empty-array
# expansion under `set -u`.
set -euo pipefail

fail() { printf '[secrets-gate] %s\n' "$1" >&2; exit 1; }

SCRIPT_PATH=$(cd "$(dirname "$0")" && pwd)/$(basename "$0")

is_dump_name() {
  case "$1" in
    database-updated.sql|database-updated*.sql|cms-export.sql|*.sql.dump|*.dump.sql) return 0 ;;
    *) return 1 ;;
  esac
}

is_reviewed_sql_dir() {
  case "$1" in
    ops/sql/*|backend/database/migrations/*|database/migrations/*) return 0 ;;
    *) return 1 ;;
  esac
}

scan_paths() {
  local source="$1" path checked=0

  while IFS= read -r path; do
    [ -n "$path" ] || continue
    checked=$((checked + 1))

    if is_dump_name "$path"; then
      fail "credential dump is tracked: $path"
    fi

    case "$path" in
      *.sql)
        if ! is_reviewed_sql_dir "$path"; then
          if git grep -I -q -E '\$2y\$|\$argon2|AIzaSy[0-9A-Za-z_-]{20,}|ghp_[0-9A-Za-z]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----' -- "$path" 2>/dev/null; then
            fail "credential-shaped content in tracked SQL: $path"
          fi
        fi ;;
    esac
  done < <(
    if [ "$source" = "--staged" ]; then
      git diff --cached --name-only --diff-filter=ACMR
    else
      git ls-files
    fi
  )

  printf '[secrets-gate] scanned %s path(s)\n' "$checked"
}

self_test() {
  local tmp
  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT

  git -C "$tmp" init -q
  printf 'CREATE TABLE x (id int);\n' > "$tmp/schema.sql"
  git -C "$tmp" add schema.sql
  (cd "$tmp" && bash "$SCRIPT_PATH") || fail "self-test: clean schema flagged"

  printf 'INSERT INTO users VALUES (1,"$2y$12$abcdefghijklmnopqrstuv");\n' > "$tmp/database-updated.sql"
  git -C "$tmp" add database-updated.sql
  if (cd "$tmp" && bash "$SCRIPT_PATH" >/dev/null 2>&1); then
    fail "self-test: dump was not flagged"
  fi

  printf '[secrets-gate] self-test passed\n'
}

case "${1:-}" in
  --self-test) self_test ;;
  --staged) scan_paths --staged ;;
  "") scan_paths ;;
  *) fail "unknown argument: $1" ;;
esac
```

```bash
chmod +x ops/scripts/check-tracked-secrets.sh
```

- [ ] **Step 3: Run the self-test and the real scan**

```bash
bash ops/scripts/check-tracked-secrets.sh --self-test
bash ops/scripts/check-tracked-secrets.sh
```

Expected: self-test passes; real scan passes now that the dump is untracked. Then temporarily re-stage the dump to prove the gate catches it:

```bash
git add -f database-updated.sql && (bash ops/scripts/check-tracked-secrets.sh --staged; echo "exit=$?"); git rm --cached database-updated.sql
```

Expected: exit 1 with `credential dump is tracked`.

- [ ] **Step 4: Wire the gate into the pre-commit hook and CI**

In `.githooks/pre-commit`, run the gate before the lockfile check:

```bash
repo_root=$(git rev-parse --show-toplevel)
"$repo_root/ops/scripts/check-tracked-secrets.sh" --staged
```

In `.github/workflows/backend.yml`, add a job step after checkout in the validation job:

```yaml
      - name: Tracked-file secret gate
        run: bash ops/scripts/check-tracked-secrets.sh
```

- [ ] **Step 5: Commit**

```bash
git add .gitignore ops/scripts/check-tracked-secrets.sh .githooks/pre-commit .github/workflows/backend.yml
git commit -m "security: untrack credential dump and add tracked-secret gate"
```

---

### Task 2: Rotate every credential the dump exposed

**Files:**
- Create: `ops/SECURITY-ROTATION-2026-11-20.md`
- Modify (only if facts changed): `ops/ENVIRONMENT.md`, `ops/SIPP-PUSH.md`

**Interfaces:**
- Consumes: Task 1 removed the file from tracking. Rotation can start immediately; it does not depend on the history purge.
- Produces: an evidence table the operator fills in when each credential is revoked. The audit is not closed until every row has a date and a verifier.

- [ ] **Step 1: Write the runbook with the exact rotation order**

The runbook must contain these sections, each with a verification command and an evidence row:

1. **Google API key** (`youtube_api_key`): create a replacement key restricted to YouTube Data API v3 and the server IP, update the setting through Filament SiteSettings, delete the old key in Google Cloud console, then run `php artisan integrations:sync-youtube` and confirm `integration_runs` records success without the old key.
2. **SIPP integration key** (`sipp_api_key`): request reissue from the SIPP owner, update the setting, confirm `php artisan integrations:sync-sipp` succeeds, then confirm the old key is rejected by the provider.
3. **Admin and staff passwords**: reset both accounts (NIP `199309172020121010`, `199002152015021001`) through the CMS password change flow or `php artisan` user update, then confirm old sessions are gone (`sessions` table empty for both users).
4. **`office-sync` Sanctum token**: revoke it, then reissue only if the office runner still needs one (`POST /api/v1/admin/sipp-schedules/push-token`). Confirm the old plaintext token gets 401 on `GET /api/v1/admin/sipp-schedules`.
5. **Evidence table**: credential, rotated at, rotated by, old value revoked (yes/no), verification command, output hash. Never paste the secret value itself.

- [ ] **Step 2: Document the rotation's blast radius**

State which services consume each key and which deploys must restart (Node frontend for the runtime shared secret is unrelated to these keys; note that explicitly to prevent a wrong restart).

- [ ] **Step 3: Cross-link**

Add a line to `ops/ENVIRONMENT.md` under the secrets section pointing at the runbook, and to `ops/SIPP-PUSH.md` under token issuance noting that a leaked token must be revoked and reissued, never reused.

- [ ] **Step 4: Commit**

```bash
git add ops/SECURITY-ROTATION-2026-11-20.md ops/ENVIRONMENT.md ops/SIPP-PUSH.md
git commit -m "docs(ops): add credential rotation runbook for 2026-11-20 exposure"
```

- [ ] **Step 5: Operator executes the runbook**

No code commit. Paste the completed evidence table into the runbook (secrets redacted) and commit that separately:

```bash
git add ops/SECURITY-ROTATION-2026-11-20.md
git commit -m "docs(ops): record credential rotation evidence"
```

---

### Task 3: Patch Next.js

**Files:**
- Modify: `frontend/package.json:46`
- Modify: `frontend/package-lock.json`

- [ ] **Step 1: Confirm the advisory state before the bump**

```bash
cd frontend && npm audit --omit=dev 2>&1 | tail -5
```

Expected: `1 moderate severity vulnerability`, next 16.0.0 - 16.4.4.

- [ ] **Step 2: Bump the pin and regenerate the lockfile**

```bash
cd frontend
npm install --save-exact next@16.4.6
```

Expected: `package.json` shows `"next": "16.4.6"`; lockfile updated; no other dependency moves.

- [ ] **Step 3: Re-run the audit**

```bash
npm audit --omit=dev
```

Expected: `found 0 vulnerabilities`.

- [ ] **Step 4: Run the full frontend gate**

```bash
npm run typecheck
npm run lint
npm run test
npm run check:client-boundary
npm run check:isr-manifest
CI=1 CI_ALLOW_EMPTY_CMS_PRERENDER=1 npm run build:validation
```

Expected: all green. Pay attention to `check:isr-manifest` because the bump changes the vendored Next internals.

- [ ] **Step 5: Commit**

```bash
git add frontend/package.json frontend/package-lock.json
git commit -m "chore(deps): bump next to 16.4.6 for GHSA advisory bundle"
```

---

### Task 4: Enforce the storage deny rule in packaging

**Files:**
- Create: `ops/bootstrap/storage-htaccess.txt`
- Modify: `ops/scripts/cpanel-package.sh:389`
- Test: `backend/tests/Unit/Ops/StorageHtaccessTemplateTest.php`

- [ ] **Step 1: Write the failing static regression test**

```php
<?php

declare(strict_types=1);

namespace Tests\Unit\Ops;

use PHPUnit\Framework\TestCase;

final class StorageHtaccessTemplateTest extends TestCase
{
    private function repoRoot(): string
    {
        return dirname(__DIR__, 4);
    }

    public function test_template_hardens_without_denying_media(): void
    {
        $template = $this->repoRoot().'/ops/bootstrap/storage-htaccess.txt';
        $this->assertFileExists($template);
        $body = (string) file_get_contents($template);

        $this->assertMatchesRegularExpression('/Options -Indexes/', $body);
        $this->assertMatchesRegularExpression('/<FilesMatch/', $body);
        $this->assertMatchesRegularExpression('/Require all denied/', $body);

        // The public disk serves images and PDFs. A bare top-level deny would
        // 403 every media URL, so the deny must live inside FilesMatch only.
        $this->assertDoesNotMatchRegularExpression('/^Require all denied$/m', $body);
    }

    public function test_packaging_installs_the_template_for_both_layouts(): void
    {
        $script = (string) file_get_contents($this->repoRoot().'/ops/scripts/cpanel-package.sh');
        $this->assertStringContainsString('storage-htaccess.txt', $script);
        $this->assertStringContainsString('$BUILD_DIR/storage/.htaccess', $script);
        $this->assertStringContainsString('$BUILD_DIR/backend/public/storage/.htaccess', $script);
        $this->assertStringNotContainsString(
            'Create public_html/storage/.htaccess with: Require all denied (security)',
            $script,
        );
    }
}
```

- [ ] **Step 2: Run it and watch it fail**

```bash
cd backend && php artisan test --filter=StorageHtaccessTemplateTest
```

Expected: FAIL, template missing.

- [ ] **Step 3: Create the template and wire the packaging script**

`ops/bootstrap/storage-htaccess.txt`:

```apache
# Public-disk hardening for the real media directory (PUBLIC_DISK_ROOT).
# Images, PDFs and attachments must stay readable from here, so this does NOT
# deny everything: it denies directory listing and every server-side handler,
# which is the code-execution and enumeration surface an upload could reach.
Options -Indexes -ExecCGI
<IfModule mod_php.c>
    php_flag engine off
</IfModule>
RemoveHandler .php .phtml .phar .cgi .pl .py .sh
RemoveType .php .phtml .phar .cgi .pl .py .sh
<FilesMatch "\.(php[0-9]?|phtml|phar|cgi|pl|py|sh)$">
    <IfModule mod_authz_core.c>
        Require all denied
    </IfModule>
    <IfModule !mod_authz_core.c>
        Order allow,deny
        Deny from all
    </IfModule>
</FilesMatch>
```

Why not `Require all denied`: `ops/CPANEL_DEPLOYMENT.md` step says to deny the whole
directory, but `PUBLIC_DISK_ROOT` points at `public_html/storage`, so a
top-level deny would 403 every `/storage/...` image and PDF. Correct the
runbook text in the same commit.

In `ops/scripts/cpanel-package.sh`, install the rule for both layouts. After the
`public_html` layout block, add:

```bash
# Public disk hardening for both layouts: the media directory must stay
# readable while refusing handlers and directory listing.
if [ "$LAYOUT" = "public-html" ]; then
  mkdir -p "$BUILD_DIR/storage"
  cp "$PROJECT_DIR/ops/bootstrap/storage-htaccess.txt" "$BUILD_DIR/storage/.htaccess"
  [[ -s "$BUILD_DIR/storage/.htaccess" ]] || {
    echo "ERROR: storage hardening rule missing from package" >&2
    exit 1
  }
else
  mkdir -p "$BUILD_DIR/backend/public/storage"
  cp "$PROJECT_DIR/ops/bootstrap/storage-htaccess.txt" "$BUILD_DIR/backend/public/storage/.htaccess"
  [[ -s "$BUILD_DIR/backend/public/storage/.htaccess" ]] || {
    echo "ERROR: storage hardening rule missing from package" >&2
    exit 1
  }
fi
```

Replace the printed manual step:

```bash
echo "   5. storage/.htaccess is packaged: directory listing and script handlers denied"
```

Update `ops/CPANEL_DEPLOYMENT.md` step 4 and its Security section to describe
handler denial, not a blanket deny.

- [ ] **Step 4: Run the test and a packaging dry run**

```bash
cd backend && php artisan test --filter=StorageHtaccessTemplateTest
cd .. && bash ops/scripts/cpanel-split-packages.sh --help >/dev/null 2>&1 || true
```

Expected: test PASS. If a full packaging run is safe locally (`ops/scripts/cpanel-package.sh`), run it with the same env the release workflow uses and confirm `storage/.htaccess` exists in the output tree.

- [ ] **Step 5: Commit**

```bash
git add ops/bootstrap/storage-htaccess.txt ops/scripts/cpanel-package.sh backend/tests/Unit/Ops/StorageHtaccessTemplateTest.php
git commit -m "fix(ops): package the storage deny rule instead of printing it"
```

---

### Task 5: Gate localhost iframes to non-production

**Files:**
- Create: `backend/app/Support/Content/IframeAllowlist.php`
- Modify: `backend/config/purifier.php:50-64`
- Test: `backend/tests/Unit/Support/Content/IframeAllowlistTest.php`
- Modify test: `backend/tests/Feature/PurifierIframeAllowlistTest.php`

- [ ] **Step 1: Write the failing environment matrix test**

```php
<?php

declare(strict_types=1);

namespace Tests\Unit\Support\Content;

use App\Support\Content\IframeAllowlist;
use Tests\TestCase;

final class IframeAllowlistTest extends TestCase
{
    public function test_production_excludes_loopback_hosts(): void
    {
        $this->app['env'] = 'production';
        config(['app.url' => 'https://api.pn-tanahgrogot.go.id']);
        $regex = IframeAllowlist::regexp();

        $this->assertDoesNotMatchRegularExpression($regex, 'http://127.0.0.1:8080/storage/x');
        $this->assertDoesNotMatchRegularExpression($regex, 'http://localhost:8000/storage/x');
        $this->assertMatchesRegularExpression($regex, 'https://www.youtube.com/embed/abc');
        $this->assertMatchesRegularExpression($regex, 'https://api.pn-tanahgrogot.go.id/storage/doc.pdf');
    }

    public function test_local_and_testing_allow_loopback_hosts(): void
    {
        foreach (['local', 'testing'] as $env) {
            $this->app['env'] = $env;
            $regex = IframeAllowlist::regexp();
            $this->assertMatchesRegularExpression($regex, 'http://127.0.0.1:8080/storage/x', $env);
            $this->assertMatchesRegularExpression($regex, 'http://localhost:8000/storage/x', $env);
        }
    }
}
```

- [ ] **Step 2: Run it and watch it fail**

```bash
cd backend && php artisan test --filter=IframeAllowlistTest
```

Expected: FAIL, class not found.

- [ ] **Step 3: Extract the policy class and point the config at it**

`backend/app/Support/Content/IframeAllowlist.php`:

```php
<?php

declare(strict_types=1);

namespace App\Support\Content;

/**
 * Builds the HTMLPurifier iframe source allowlist for the post-content profile.
 *
 * Approved embed providers are always allowed. The canonical APP_URL host is
 * always allowed for self-hosted /storage embeds. Loopback hosts are a local
 * development convenience and must never survive into production content,
 * because a framed loopback URL targets the reader's own machine.
 */
final class IframeAllowlist
{
    /** @var list<string> */
    private const EMBED_HOSTS = [
        'www\\.youtube\\.com/embed/',
        'youtube\\.com/embed/',
        'www\\.youtube-nocookie\\.com/embed/',
        'youtube-nocookie\\.com/embed/',
        'player\\.vimeo\\.com/video/',
    ];

    public static function regexp(): string
    {
        $alternatives = self::EMBED_HOSTS;

        if (app()->environment(['local', 'testing'])) {
            $alternatives[] = '(?:localhost|127\\.0\\.0\\.1):[0-9]+/storage/';
        }

        $appHost = (string) parse_url((string) (config('app.url') ?: env('APP_URL', 'http://localhost')), PHP_URL_HOST);
        $alternatives[] = preg_quote($appHost, '%').'(?::[0-9]+)?/storage/';

        return '%^(https?://|//)('.implode('|', $alternatives).')%';
    }
}
```

In `backend/config/purifier.php`, replace the inline pattern:

```php
'URI.SafeIframeRegexp' => \App\Support\Content\IframeAllowlist::regexp(),
```

- [ ] **Step 4: Extend the existing feature test**

In `backend/tests/Feature/PurifierIframeAllowlistTest.php`, add a production case. The profile regex is resolved at boot with the testing environment, so the test must rebuild that one config value after switching the environment:

```php
public function test_loopback_iframe_is_stripped_in_production(): void
{
    $this->app['env'] = 'production';
    config([
        'app.url' => 'https://api.pn-tanahgrogot.go.id',
        'purifier.settings.post-content.URI.SafeIframeRegexp' => \App\Support\Content\IframeAllowlist::regexp(),
    ]);

    $cleaned = clean('<iframe src="http://127.0.0.1:8080/storage/x"></iframe>', 'post-content');

    $this->assertStringNotContainsString('iframe', $cleaned);
}
```

Leave the existing YouTube/Vimeo cases untouched: they prove the provider hosts survive in every environment.

- [ ] **Step 5: Run both tests**

```bash
cd backend && php artisan test --filter='IframeAllowlist|PurifierIframe'
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add backend/app/Support/Content/IframeAllowlist.php backend/config/purifier.php backend/tests/Unit/Support/Content/IframeAllowlistTest.php backend/tests/Feature/PurifierIframeAllowlistTest.php
git commit -m "fix(content): gate loopback iframe sources to non-production"
```

---

### Task 6: Bind the query string in the legacy runtime signature

**Files:**
- Modify: `backend/app/Http/Middleware/ValidateApiSignature.php`
- Modify: `backend/config/app.php`
- Modify: `frontend/src/lib/cms-transport.ts`
- Modify: `backend/tests/Concerns/SignsApiRequests.php`
- Test: `backend/tests/Feature/Middleware/ValidateApiSignatureQueryBindingTest.php`
- Test: `frontend/src/lib/cms-transport.query-binding.test.ts`

**Interfaces:**
- Produces: config key `app.legacy_signature_query_binding` with values `off`, `dual`, `on`. `off` preserves today's string to sign. `dual` accepts the bound string first, then falls back to the unbound string. `on` accepts only the bound string.
- Produces: `signedGetJson(..., ?string $binding = null)` and `signedPostJson(..., ?string $binding = null)` in the test concern where `null` means "use the configured mode".

- [ ] **Step 1: Write the failing backend mode matrix**

```php
<?php

declare(strict_types=1);

namespace Tests\Feature\Middleware;

use Illuminate\Support\Facades\Date;
use Tests\TestCase;

final class ValidateApiSignatureQueryBindingTest extends TestCase
{
    private function sign(string $uri, bool $bindQuery): array
    {
        $timestamp = Date::now()->getTimestamp();
        $parts = parse_url($uri);
        $path = '/'.ltrim($parts['path'] ?? $uri, '/');
        $rawQuery = $parts['query'] ?? '';
        $canonicalQuery = $bindQuery
            ? \App\Support\ApiSignature\CanonicalQuery::canonicalize($rawQuery)
            : '';
        $material = $bindQuery
            ? [$timestamp, 'GET', $path, $canonicalQuery, hash('sha256', '')]
            : [$timestamp, 'GET', $path, hash('sha256', '')];

        return [
            'X-API-Timestamp' => (string) $timestamp,
            'X-API-Signature' => hash_hmac('sha256', implode('.', $material), config('app.api_shared_secret')),
            'Accept' => 'application/json',
        ];
    }

    public function test_off_mode_accepts_unbound_and_rejects_bound(): void
    {
        config(['app.legacy_signature_query_binding' => 'off']);
        $this->get('/api/v1/public/posts?page=1', $this->sign('/api/v1/public/posts?page=1', false))->assertOk();
        $this->get('/api/v1/public/posts?page=1', $this->sign('/api/v1/public/posts?page=1', true))->assertStatus(401);
    }

    public function test_dual_mode_accepts_both(): void
    {
        config(['app.legacy_signature_query_binding' => 'dual']);
        $this->get('/api/v1/public/posts?page=1', $this->sign('/api/v1/public/posts?page=1', false))->assertOk();
        $this->get('/api/v1/public/posts?page=1', $this->sign('/api/v1/public/posts?page=1', true))->assertOk();
    }

    public function test_on_mode_rejects_unbound_and_accepts_bound(): void
    {
        config(['app.legacy_signature_query_binding' => 'on']);
        $this->get('/api/v1/public/posts?page=1', $this->sign('/api/v1/public/posts?page=1', false))->assertStatus(401);
        $this->get('/api/v1/public/posts?page=1', $this->sign('/api/v1/public/posts?page=1', true))->assertOk();
    }

    public function test_bound_signature_does_not_transfer_to_another_query(): void
    {
        config(['app.legacy_signature_query_binding' => 'on']);
        $signed = $this->sign('/api/v1/public/search?q=pidana', true);
        $this->get('/api/v1/public/search?q=perdata', $signed)->assertStatus(401);
    }
}
```

- [ ] **Step 2: Run it and watch it fail**

```bash
cd backend && php artisan test --filter=ValidateApiSignatureQueryBindingTest
```

Expected: FAIL on the bound-signature cases.

- [ ] **Step 3: Implement the mode logic**

In `backend/config/app.php`, next to `api_signature_skip`:

```php
// off: legacy unbound string. dual: accept bound, then unbound (rollout).
// on: bound only. Flip to on after the Node runtime signs the canonical query.
'legacy_signature_query_binding' => env('API_LEGACY_QUERY_BINDING', 'dual'),
```

In `ValidateApiSignature`, legacy branch:

```php
$mode = (string) config('app.legacy_signature_query_binding', 'dual');
$rawQuery = $request->server->get('QUERY_STRING');
$canonicalQuery = '';

if ($mode !== 'off') {
    try {
        $canonicalQuery = CanonicalQuery::canonicalize(is_string($rawQuery) ? $rawQuery : '');
    } catch (MalformedQueryException) {
        return $this->unauthorized('Malformed query string');
    }
}

$unbound = implode('.', [(string) $timestamp, $method, $path, $bodyHash]);
$bound = implode('.', [(string) $timestamp, $method, $path, $canonicalQuery, $bodyHash]);

$candidates = match ($mode) {
    'on' => [$bound],
    'off' => [$unbound],
    default => [$bound, $unbound],
};

$valid = false;
foreach ($candidates as $material) {
    if (hash_equals(hash_hmac('sha256', $material, $sharedSecret), $signatureHeader)) {
        $valid = true;
        break;
    }
}

if (! $valid) {
    return $this->unauthorized('Invalid signature');
}
```

Do not change the build-v1 branch, the timestamp windows, or the `hash_equals` comparison.

- [ ] **Step 4: Update the frontend runtime canonical string**

In `frontend/src/lib/cms-transport.ts`, change the runtime branch to include the canonical query:

```ts
  } else {
    let canonicalQuery = "";
    try {
      canonicalQuery = canonicalizeQuery(options.rawQuery ?? "");
    } catch (err) {
      if (err instanceof MalformedQueryError) {
        throw new ApiConfigError("Malformed query string for runtime signature.");
      }
      throw err;
    }
    canonical = buildRuntimeCanonicalString(
      timestamp,
      method,
      options.signedPath,
      canonicalQuery,
      bodyHash,
    );
  }
```

Update `buildRuntimeCanonicalString` to `(timestamp, method, path, canonicalQuery, bodyHash)` and join with `.` in that order. Update every caller, including the POST visitor beacon (empty query signs as an empty segment).

- [ ] **Step 5: Update the shared test concern**

Change `signedGetJson` and `signedPostJson` in `backend/tests/Concerns/SignsApiRequests.php` to accept `?string $binding = null` and to build the bound material when `$binding === null ? config('app.legacy_signature_query_binding', 'dual') !== 'off' : $binding === 'bound'`. Keep the existing default callers green by defaulting to the configured mode.

- [ ] **Step 6: Write the failing frontend test**

```ts
import { describe, expect, it } from "vitest";
import { canonicalizeQuery } from "@/lib/canonical-query";
import { buildRuntimeCanonicalString } from "@/lib/cms-transport";

describe("runtime canonical string binds the query", () => {
  it("includes the canonical query segment", () => {
    const query = canonicalizeQuery("b=2&a=1");
    expect(buildRuntimeCanonicalString(1700000000, "GET", "/api/v1/public/posts", query, "abc"))
      .toBe(`1700000000.GET./api/v1/public/posts.${query}.abc`);
  });

  it("still signs an empty query for POST requests", () => {
    expect(buildRuntimeCanonicalString(1700000000, "POST", "/api/v1/public/visitors", "", "abc"))
      .toBe("1700000000.POST./api/v1/public/visitors..abc");
  });
});
```

Export `buildRuntimeCanonicalString` if it is not already exported.

- [ ] **Step 7: Run both suites**

```bash
cd backend && php artisan test --filter='ValidateApiSignature|PublicApi'
cd ../frontend && npm run test -- cms-transport
```

Expected: PASS. Watch for fixtures that assert the old string: update them to the bound form.

- [ ] **Step 8: Document the rollout**

In `ops/ENVIRONMENT.md`, add `API_LEGACY_QUERY_BINDING` with the rollout sequence: deploy backend with `dual`, restart the Node frontend so it signs the bound form, watch for 401s, then set `on`. Add the same note to `ops/DEPLOYMENT.md` if that file lists env vars.

- [ ] **Step 9: Commit**

```bash
git add backend/app/Http/Middleware/ValidateApiSignature.php backend/config/app.php frontend/src/lib/cms-transport.ts backend/tests/Concerns/SignsApiRequests.php backend/tests/Feature/Middleware/ValidateApiSignatureQueryBindingTest.php frontend/src/lib/cms-transport.query-binding.test.ts ops/ENVIRONMENT.md
git commit -m "feat(api): bind query string in the legacy runtime signature"
```

---

### Task 7: Replace the PDF corpus scan with an index

**Files:**
- Create: `backend/database/migrations/2026_11_20_000001_create_post_pdf_references_table.php`
- Create: `backend/app/Models/PostPdfReference.php`
- Create: `backend/app/Support/Media/PdfReferenceIndexer.php`
- Create: `backend/app/Observers/PostPdfReferenceObserver.php`
- Create: `backend/app/Console/Commands/IndexPdfReferences.php`
- Modify: `backend/app/Support/Media/PdfPublicationAccess.php`
- Modify: `backend/app/Providers/AppServiceProvider.php` (register the observer)
- Test: `backend/tests/Unit/Support/Media/PdfReferenceIndexerTest.php`
- Test: `backend/tests/Feature/Media/PdfReferenceIndexTest.php`

**Interfaces:**
- Produces: table `post_pdf_references` with `post_id`, `path`, `created_at`, `updated_at`, unique `(post_id, path)`, index on `path`.
- Produces: `PdfReferenceIndexer::pathsFor(string $html): array<int, string>` returning unique `/storage`-relative paths from anchors only.
- Consumes: `PdfPublicationAccess::contentReferencesPath` anchor rules. Extract the anchor-matching logic into the indexer and have `PdfPublicationAccess` delegate, so there is one definition of "referenced".

- [ ] **Step 1: Write the failing extraction test**

```php
<?php

declare(strict_types=1);

namespace Tests\Unit\Support\Media;

use App\Support\Media\PdfReferenceIndexer;
use Tests\TestCase;

final class PdfReferenceIndexerTest extends TestCase
{
    public function test_extracts_only_storage_anchors(): void
    {
        $html = <<<'HTML'
        <p><a href="/storage/attachments/a.pdf">A</a></p>
        <p><a href="https://api.pn-tanahgrogot.go.id/storage/media/b.pdf">B</a></p>
        <p><a href="/storage/attachments/a.pdf">duplicate</a></p>
        <p><a href="/storage/attachments/c.pdf?download=1">query</a></p>
        <p><img src="/storage/media/d.png"></p>
        HTML;

        $this->assertSame(
            ['attachments/a.pdf', 'media/b.pdf'],
            PdfReferenceIndexer::pathsFor($html),
        );
    }
}
```

- [ ] **Step 2: Write the failing feature test**

```php
<?php

declare(strict_types=1);

namespace Tests\Feature\Media;

use App\Models\Post;
use App\Models\PostPdfReference;
use App\Support\Media\PdfPublicationAccess;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class PdfReferenceIndexTest extends TestCase
{
    use RefreshDatabase;

    public function test_saving_a_post_indexes_its_pdf_anchors(): void
    {
        $post = Post::factory()->create([
            'content' => '<p><a href="/storage/attachments/a.pdf">A</a></p>',
            'status' => 'published',
            'post_type' => 'post',
            'published_at' => now(),
        ]);

        $this->assertDatabaseHas('post_pdf_references', [
            'post_id' => $post->id,
            'path' => 'attachments/a.pdf',
        ]);
        $this->assertTrue(app(PdfPublicationAccess::class)->allows('attachments/a.pdf'));
    }

    public function test_unpublishing_and_deleting_removes_access(): void
    {
        $post = Post::factory()->create([
            'content' => '<p><a href="/storage/attachments/a.pdf">A</a></p>',
            'status' => 'published',
            'post_type' => 'post',
            'published_at' => now(),
        ]);

        $post->update(['status' => 'draft']);
        $this->assertFalse(app(PdfPublicationAccess::class)->allows('attachments/a.pdf'));

        $post->update(['status' => 'published']);
        $post->delete();
        $this->assertFalse(app(PdfPublicationAccess::class)->allows('attachments/a.pdf'));
    }
}
```

- [ ] **Step 3: Run both and watch them fail**

```bash
cd backend && php artisan test --filter='PdfReferenceIndexerTest|PdfReferenceIndexTest'
```

Expected: FAIL, missing class, table and index.

- [ ] **Step 4: Create the migration, model and indexer**

Migration:

```php
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('post_pdf_references', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('post_id')->constrained()->cascadeOnDelete();
            $table->string('path', 255);
            $table->timestamps();
            $table->unique(['post_id', 'path']);
            $table->index('path');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('post_pdf_references');
    }
};
```

Model `PostPdfReference` with `$fillable = ['post_id', 'path']` and a `post()` belongsTo.

Indexer:

```php
<?php

declare(strict_types=1);

namespace App\Support\Media;

use DOMDocument;

final class PdfReferenceIndexer
{
    /**
     * Unique /storage-relative paths referenced by anchors in the supplied HTML.
     * Only anchor href values count; images and other media do not expose PDFs.
     *
     * @return list<string>
     */
    public static function pathsFor(?string $html): array
    {
        if ($html === null || trim($html) === '') {
            return [];
        }

        $document = new DOMDocument;
        if (! $document->loadHTML('<?xml encoding="utf-8"?>'.$html, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING)) {
            return [];
        }

        $storageUrl = parse_url((string) config('filesystems.disks.public.url'));
        $paths = [];

        foreach ($document->getElementsByTagName('a') as $anchor) {
            $href = $anchor->getAttribute('href');
            $url = parse_url($href);
            if ($url === false || isset($url['query'])) {
                continue;
            }

            $path = $url['path'] ?? '';
            if (! str_starts_with($path, '/storage/')) {
                continue;
            }

            $relative = substr($path, strlen('/storage/'));
            if ($relative === '' || str_contains($relative, '..')) {
                continue;
            }

            $hasHost = isset($url['host'], $url['scheme']);
            if ($hasHost && (
                $storageUrl === false
                || strtolower($url['scheme']) !== strtolower($storageUrl['scheme'] ?? '')
                || strtolower($url['host']) !== strtolower($storageUrl['host'] ?? '')
                || ($url['port'] ?? null) !== ($storageUrl['port'] ?? null)
            )) {
                continue;
            }

            if (isset($url['user']) || isset($url['pass'])) {
                continue;
            }

            $paths[$relative] = true;
        }

        return array_keys($paths);
    }
}
```

- [ ] **Step 5: Add the observer and registration**

```php
<?php

declare(strict_types=1);

namespace App\Observers;

use App\Models\Post;
use App\Models\PostPdfReference;
use App\Support\Media\PdfReferenceIndexer;

final class PostPdfReferenceObserver
{
    public function saved(Post $post): void
    {
        if (! $post->wasRecentlyCreated && ! $post->wasChanged(['content', 'status', 'published_at', 'post_type'])) {
            return;
        }

        PostPdfReference::query()->where('post_id', $post->id)->delete();

        if (! $post->isPublished()) {
            return;
        }

        foreach (PdfReferenceIndexer::pathsFor($post->content) as $path) {
            PostPdfReference::query()->create(['post_id' => $post->id, 'path' => $path]);
        }
    }

    public function deleted(Post $post): void
    {
        PostPdfReference::query()->where('post_id', $post->id)->delete();
    }
}
```

Use `Post::isPublished()` directly: it is the canonical in-memory predicate at `backend/app/Models/Post.php:168` and mirrors `scopePublished()`.

Register in `AppServiceProvider::boot()`:

```php
Post::observe(PostPdfReferenceObserver::class);
```

- [ ] **Step 6: Rewrite `PdfPublicationAccess` to use the index**

```php
public function allows(string $path): bool
{
    return PostPdfReference::query()->where('path', $path)->exists();
}
```

Delete the corpus loop. Keep `contentReferencesPath` only if another caller needs it; `allowsPreview` changes to the same signature validation followed by an index lookup scoped to that post:

```php
return PostPdfReference::query()
    ->where('post_id', $idValue)
    ->where('path', $path)
    ->exists();
```

- [ ] **Step 7: Add the backfill command**

`php artisan media:index-pdf-references` iterates posts in chunks, calls the indexer, replaces rows per post in a transaction, and prints a count. Register it in `routes/console.php` or rely on command auto-discovery (`app/Console/Commands` is auto-registered in Laravel 12).

- [ ] **Step 8: Run the tests, the backfill and the full suite**

```bash
cd backend && php artisan test --filter='PdfReferenceIndexerTest|PdfReferenceIndexTest'
php artisan media:index-pdf-references
composer test 2>&1 | tail -20
```

Expected: PASS. Tests use the in-memory SQLite database with `RefreshDatabase`, so no manual migrate step is needed. Confirm `/storage/{path}` still returns 404 for unreferenced paths and 200 for referenced ones in a feature test.

- [ ] **Step 9: Commit**

```bash
git add backend/database/migrations/2026_11_20_000001_create_post_pdf_references_table.php backend/app/Models/PostPdfReference.php backend/app/Support/Media/PdfReferenceIndexer.php backend/app/Observers/PostPdfReferenceObserver.php backend/app/Console/Commands/IndexPdfReferences.php backend/app/Support/Media/PdfPublicationAccess.php backend/app/Providers/AppServiceProvider.php backend/tests/Unit/Support/Media/PdfReferenceIndexerTest.php backend/tests/Feature/Media/PdfReferenceIndexTest.php
git commit -m "perf(media): index post PDF references instead of scanning content"
```

---

### Task 8: Final gates, review and audit record

**Files:**
- Create: `docs/audit-2026-11-20/security-remediation.md`
- Modify: `docs/INDEX.md`

- [ ] **Step 1: Run every gate**

```bash
cd backend
./vendor/bin/pint --test
./vendor/bin/phpstan analyse
composer test 2>&1 | tee /tmp/backend-final.log | tail -20

cd ../frontend
npm run typecheck
npm run lint
npm run test
npm run check:client-boundary
npm run check:isr-manifest
npm ci
npm audit --omit=dev
```

Expected: all green, `found 0 vulnerabilities`.

- [ ] **Step 2: Dispatch the reviewer subagent**

Prompt:

```text
Review the diff on branch feature/security-remediation-2026-11-20 against
/Users/macbook/Developer/php/web-cms/AGENTS.md and CONSTRAINTS.md.
Focus on: signature mode logic and hash_equals usage, migration rollback,
observer query counts, session/auth regressions, packaging script safety,
and any new secret in the diff. Findings only, file:line, severity,
smallest fix. Do not modify files.
```

Apply accepted findings, re-run the gates.

- [ ] **Step 3: Run the OCR post-generate review**

Use the `ocr_review` plugin tool on the branch diff (`preview: false`, exclude `*.md`, lockfiles, fixtures). Fix real findings; record false positives with a one-line rationale in the audit record.

- [ ] **Step 4: Write the audit record**

`docs/audit-2026-11-20/security-remediation.md` must contain: the six finding fingerprints from `~/security-audit-skill/web-cms/run-5/findings.json`, the commit that fixed each, verification command output (trimmed), rotation evidence link, residual risks (replay within the window for identical requests, nonce CSP deferred, dev-only frontend advisories), and the statement that Task 9 is pending operator approval. Link it from `docs/INDEX.md` under Archives.

- [ ] **Step 5: Commit**

```bash
git add docs/audit-2026-11-20/security-remediation.md docs/INDEX.md
git commit -m "docs(audit): record security remediation for 2026-11-20 findings"
```

---

### Task 9 (gated): Purge the dumps from git history

**Files:** none. Irreversible. Requires explicit user approval and a fresh mirror backup.

- [ ] **Step 1: Back up every ref**

```bash
cd /Users/macbook/Developer/php/web-cms
git clone --mirror . /Users/macbook/Developer/php/web-cms-backup-2026-11-20.git
```

Verify the backup opens and contains the current `main` before continuing.

- [ ] **Step 2: Rewrite history**

```bash
git filter-repo --invert-paths \
  --path database-updated.sql \
  --path cms-export.sql \
  --force
```

- [ ] **Step 3: Verify the blobs are gone**

```bash
git log --all --oneline -S "AIzaSy" -- "*.sql"
git log --all --oneline -S '$2y$' -- "*.sql"
git ls-files | grep -E 'database-updated|cms-export' && echo "STILL TRACKED" || echo "clean"
```

Expected: no commits for the key search except unrelated fixtures, no tracked dump.

- [ ] **Step 4: Coordinate the force push**

Announce to every collaborator and CI owner: old clones must be re-cloned, not pulled. Only then:

```bash
git push --force-with-lease origin main
git push --force-with-lease --tags origin
```

- [ ] **Step 5: Invalidate the exposed material**

Confirm Task 2 evidence is complete. If rotation happened before the purge, re-check that no key created after the leak used the old value.

- [ ] **Step 6: Record completion**

Append the purge date, backup location, verified commands and force-push confirmation to `docs/audit-2026-11-20/security-remediation.md`, then commit:

```bash
git add docs/audit-2026-11-20/security-remediation.md
git commit -m "docs(audit): record git history purge for leaked dumps"
```

---

## Verification Checklist

- [ ] `bash ops/scripts/check-tracked-secrets.sh` exits 0 on a clean tree and 1 on a staged dump.
- [ ] `git ls-files` contains no dump.
- [ ] `composer audit --no-dev` and `npm audit --omit=dev` report zero.
- [ ] `php artisan test` and `npm run test` green; `pint --test` and `phpstan` green.
- [ ] `check:client-boundary`, `check:isr-manifest`, `build:validation` green.
- [ ] Storage template exists, packaging installs it, static test green.
- [ ] Production purifier strips loopback iframes; local keeps them.
- [ ] Legacy signature: `dual` accepts both forms, `on` rejects unbound; a bound signature fails on a different query.
- [ ] `post_pdf_references` populated on save, emptied on unpublish/delete; `/storage/{path}` decision is a single indexed query.
- [ ] Reviewer and OCR findings resolved or documented.
- [ ] Rotation evidence table complete.
- [ ] Task 9 approved, backed up and executed.

## Out of Scope

- Nonce-based CSP (ADR-004). Its own plan; the audit rates it informational because both sanitizer layers hold.
- Frontend dev-only transitive advisories (unchanged by this plan).
- Updater V2 state-machine hardening beyond the existing controls.
- Adding nonce storage to the legacy signature protocol. Query binding closes the integrity gap; identical-request replay stays within the 300 s window and is idempotent for GET.

## Rollback

- Tasks 1, 3, 4, 5, 6, 7: `git revert <commit>` per task. Task 6 rollback is setting `API_LEGACY_QUERY_BINDING=off` without redeploying, which restores the old acceptance rule immediately.
- Task 9: restore from the mirror backup, force-push again, then re-rotate anything created after the purge.
- If the PDF index misbehaves in production, keep the migration and set `PdfPublicationAccess` to fall back to the extracted anchor matcher behind a config flag for one release, then remove it.
