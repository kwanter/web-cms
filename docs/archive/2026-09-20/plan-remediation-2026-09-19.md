# Top Fixes Remediation — Implementation Plan

> **For agentic workers:** REQUIRED: Use subagent-per-task execution (recommended) or the plans skill execute mode, task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Fix the three highest-severity audit findings — (1) release artifacts signed over the empty string, (2) the API spec-drift CI gate that has never failed, (3) the inert Survey policy guard — each with regression tests.

**Architecture:** Fix 1 extracts the inline workflow signing into a dependency-free PHP CLI script (`ops/scripts/sign-release-digest.php`) that validates the digest, signs it, and immediately verifies its own signature — making the previously untestable YAML logic unit-testable, then wires the workflow to it with the digest passed as an argument (not env inheritance). Fix 2 corrects a `git diff` pathspec made cwd-relative by the job's `working-directory`. Fix 3 wires the existing `SurveyPolicy` via `authorizeResource` so policy edits take effect.

**Tech Stack:** PHP 8.3 (libsodium, PHPUnit 11, Laravel 12), GitHub Actions YAML, PHPUnit SQLite in-memory.

**Sources:** Audit session 2026-09-19 (deep-dive findings P5a/P5b/P7; graph + first-hand verification).

## Global Constraints

- PHP 8.3+, Laravel 12; no new Composer/npm dependencies.
- `ops/scripts/sign-release-digest.php` must be dependency-free (no Composer autoload) — release CI may lack `vendor/`.
- Never run `php artisan optimize:clear`; `composer test` runs `preflight.sh` and deletes `bootstrap/cache/*.php` (do not run while a dev server is mid-request).
- Tests: `cd backend && php artisan test --filter=<Name>`; full gate `cd backend && composer test`.
- Style: `cd backend && ./vendor/bin/pint` on changed PHP files; `php -l` on new scripts.
- Plan file + all commits live on branch `feature/remediation-2026-09-19` (this branch). One plan = one branch.
- Conventional commits; stage specific files only (never `git add -A`).
- The operator secret/variable task (Task 5) is blocking for the next release; the signing script hard-fails when `EXPECTED_PUBLIC_KEY` is absent.

## Pre-flight facts (verified 2026-09-19)

- `release.yml:379` PHP child reads `getenv("SHA256")`; the digest is only a non-exported bash variable → `hex2bin(false)` returns `""` → guard misses → signature covers the empty string → runtime `ArtifactVerifier` fails closed. Introduced 2026-08-11 (`24514f9`), shipped since v1.6.1.
- `backend.yml:171` runs `git diff --exit-code -- backend/storage/api-specs/openapi.json` with job `working-directory: backend` → pathspec `backend/backend/...` → exit 0 always (verified in a scratch repo: wrong path 0, right path 1).
- `SurveyController` has zero `authorize`/`Gate` calls; `SurveyPolicy` exists (both tiers = `AdminRole::isContentRole`) but is never invoked; `Survey` has no `SoftDeletes`.
- `Controller` base already uses `AuthorizesRequests` (`backend/app/Http/Controllers/Controller.php:10`).
- Roles in the system: `admin_it`, `staff_humas` — both content roles, so policy denial cannot be exercised via a role; use `Gate::before(fn () => false)` for the regression test.

## File Structure

- Create: `ops/scripts/sign-release-digest.php` — sign + verify + self-test; single responsibility.
- Create: `backend/tests/Unit/Ops/ReleaseSignerScriptTest.php` — unit tests for the script's functions + self-test mode.
- Modify: `.github/workflows/release.yml:359-385` — sign step calls the script; digest as argv; public key via `vars`.
- Modify: `.github/workflows/backend.yml` — add self-test step; add `sodium` to setup-php extensions.
- Modify: `.github/workflows/backend.yml:171` — fix spec-drift pathspec.
- Modify: `backend/app/Http/Controllers/Api/V1/Admin/SurveyController.php` — add constructor with `authorizeResource`.
- Modify: `backend/app/Policies/SurveyPolicy.php:7-10` — docblock note that the policy is now wired.
- Modify: `backend/tests/Feature/Api/V1/Admin/SurveyCrudTest.php` — add policy-denial regression test.

---

### Task 0: Branch and baseline

**Files:** none (setup only)

- [ ] **Step 1: Create branch**

```bash
cd /Users/macbook/Developer/php/web-cms
git checkout -b feature/remediation-2026-09-19
```

- [ ] **Step 2: Baseline the tests you are about to touch**

Run: `cd backend && php artisan test --filter=SurveyCrudTest`
Expected: all tests PASS (18 tests) — record the count in your notes.

---

### Task 1: Release signer script + tests

**Files:**
- Create: `ops/scripts/sign-release-digest.php`
- Test: `backend/tests/Unit/Ops/ReleaseSignerScriptTest.php`

**Interfaces:**
- Produces: `signReleaseDigest(string $digestHex, string $signingKeyB64, string $expectedPublicKeyB64): string` (base64 Ed25519 signature; throws `RuntimeException` on any invalid input, missing/empty expected key, key mismatch, or failed post-sign verification).
- Produces: `releaseSignerSelfTest(): void` (throws on failure; CLI `--self-test` prints `sign-release-digest self-test OK`).
- Produces: CLI contract — `SIGNING_KEY=<b64 secret> EXPECTED_PUBLIC_KEY=<b64 public> php ops/scripts/sign-release-digest.php <64-hex>` → base64 signature on stdout; exit 2 = usage, 1 = error, 0 = ok.
- Consumes: nothing (dependency-free; libsodium bundled with PHP).

- [ ] **Step 1: Write the failing test**

Create `backend/tests/Unit/Ops/ReleaseSignerScriptTest.php`:

```php
<?php

declare(strict_types=1);

namespace Tests\Unit\Ops;

use PHPUnit\Framework\TestCase;
use RuntimeException;

class ReleaseSignerScriptTest extends TestCase
{
    public static function setUpBeforeClass(): void
    {
        $script = dirname(__DIR__, 4).'/ops/scripts/sign-release-digest.php';
        self::assertFileExists($script, 'sign-release-digest.php must exist');
        require_once $script;
    }

    public function test_it_signs_and_verifies_a_valid_digest(): void
    {
        $keypair = sodium_crypto_sign_keypair();
        $secret = base64_encode(sodium_crypto_sign_secretkey($keypair));
        $public = base64_encode(sodium_crypto_sign_publickey($keypair));
        $digest = hash('sha256', 'release-candidate');

        $signature = \signReleaseDigest($digest, $secret, $public);

        $raw = base64_decode($signature, true);
        $this->assertNotFalse($raw);
        $this->assertSame(SODIUM_CRYPTO_SIGN_BYTES, strlen($raw));
        $this->assertTrue(sodium_crypto_sign_verify_detached($raw, hex2bin($digest), base64_decode($public)));
    }

    public function test_it_rejects_invalid_digests(): void
    {
        $keypair = sodium_crypto_sign_keypair();
        $secret = base64_encode(sodium_crypto_sign_secretkey($keypair));
        $public = base64_encode(sodium_crypto_sign_publickey($keypair));

        foreach (['', 'abc', str_repeat('z', 64), substr(hash('sha256', 'x'), 0, 63), str_repeat('0', 65)] as $bad) {
            try {
                \signReleaseDigest($bad, $secret, $public);
                $this->fail('Invalid digest accepted: '.var_export($bad, true));
            } catch (RuntimeException) {
                $this->addToAssertionCount(1);
            }
        }
    }

    public function test_it_rejects_a_key_mismatched_with_expected_public_key(): void
    {
        $keypair = sodium_crypto_sign_keypair();
        $otherPair = sodium_crypto_sign_keypair();

        $this->expectException(RuntimeException::class);

        \signReleaseDigest(
            hash('sha256', 'x'),
            base64_encode(sodium_crypto_sign_secretkey($keypair)),
            base64_encode(sodium_crypto_sign_publickey($otherPair)),
        );
    }

    public function test_self_test_mode_exits_zero(): void
    {
        $script = dirname(__DIR__, 4).'/ops/scripts/sign-release-digest.php';
        exec(escapeshellarg(PHP_BINARY).' '.escapeshellarg($script).' --self-test 2>&1', $output, $code);

        $this->assertSame(0, $code, implode("\n", $output));
    }
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && php artisan test --filter=ReleaseSignerScriptTest`
Expected: FAIL — `sign-release-digest.php must exist` (file not created yet).

- [ ] **Step 3: Implement the script**

Create `ops/scripts/sign-release-digest.php`:

```php
<?php

declare(strict_types=1);

/**
 * Signs a release artifact digest (Ed25519) and immediately verifies the
 * signature it produced. The previous inline workflow version signed the
 * empty string because the digest never reached the PHP child process via
 * getenv() (regression shipped since v1.6.1).
 *
 * Usage:
 *   SIGNING_KEY=<base64 secret key> EXPECTED_PUBLIC_KEY=<base64 public key> \
 *     php ops/scripts/sign-release-digest.php <64-hex sha256>
 *   php ops/scripts/sign-release-digest.php --self-test
 *
 * Output: base64 signature on stdout. Exit: 0 ok, 1 error, 2 usage.
 *
 * The expected key is REQUIRED: the tool refuses to produce an unpaired
 * signature (fail-closed by default, not just at the workflow layer).
 */

function signReleaseDigest(string $digestHex, string $signingKeyB64, string $expectedPublicKeyB64): string
{
    if (preg_match('/\A[0-9a-f]{64}\z/i', $digestHex) !== 1) {
        throw new RuntimeException('Invalid SHA-256 digest: expected 64 hex characters.');
    }

    $secretKey = base64_decode($signingKeyB64, true);
    if ($secretKey === false || strlen($secretKey) !== SODIUM_CRYPTO_SIGN_SECRETKEYBYTES) {
        throw new RuntimeException('Invalid signing key: expected '.SODIUM_CRYPTO_SIGN_SECRETKEYBYTES.' bytes.');
    }

    $publicKey = sodium_crypto_sign_publickey_from_secretkey($secretKey);

    if ($expectedPublicKeyB64 === '') {
        throw new RuntimeException('EXPECTED_PUBLIC_KEY is required — refusing to sign with an unpaired key.');
    }
    $expected = base64_decode($expectedPublicKeyB64, true);
    if ($expected === false || strlen($expected) !== SODIUM_CRYPTO_SIGN_PUBLICKEYBYTES) {
        throw new RuntimeException('Invalid expected public key.');
    }
    if (! hash_equals($publicKey, $expected)) {
        throw new RuntimeException('Signing key does not match EXPECTED_PUBLIC_KEY — refusing to sign.');
    }

    $hash = hex2bin($digestHex);
    if ($hash === false) {
        throw new RuntimeException('Invalid SHA-256 digest.');
    }

    $signature = sodium_crypto_sign_detached($hash, $secretKey);

    // Post-sign verification: catches wrong-message signing bugs.
    if (! sodium_crypto_sign_verify_detached($signature, $hash, $publicKey)) {
        throw new RuntimeException('Post-sign verification failed.');
    }

    return base64_encode($signature);
}

function releaseSignerAssertThrows(callable $fn, string $label): void
{
    try {
        $fn();
    } catch (RuntimeException) {
        return;
    }

    throw new RuntimeException('Self-test failed: '.$label);
}

function releaseSignerSelfTest(): void
{
    $keypair = sodium_crypto_sign_keypair();
    $secretKeyB64 = base64_encode(sodium_crypto_sign_secretkey($keypair));
    $publicKeyB64 = base64_encode(sodium_crypto_sign_publickey($keypair));
    $digest = hash('sha256', 'graphify');

    $signature = signReleaseDigest($digest, $secretKeyB64, $publicKeyB64);

    $raw = base64_decode($signature, true);
    if ($raw === false || strlen($raw) !== SODIUM_CRYPTO_SIGN_BYTES) {
        throw new RuntimeException('Self-test failed: signature has wrong size.');
    }
    if (! sodium_crypto_sign_verify_detached($raw, hex2bin($digest), sodium_crypto_sign_publickey($keypair))) {
        throw new RuntimeException('Self-test failed: signature does not verify.');
    }

    foreach (['', 'abc', str_repeat('z', 64), substr($digest, 0, 63)] as $bad) {
        releaseSignerAssertThrows(
            fn () => signReleaseDigest($bad, $secretKeyB64, $publicKeyB64),
            'bad digest accepted: '.var_export($bad, true),
        );
    }

    releaseSignerAssertThrows(
        fn () => signReleaseDigest($digest, $secretKeyB64, ''),
        'empty expected key accepted',
    );

    $otherPair = sodium_crypto_sign_keypair();
    releaseSignerAssertThrows(
        fn () => signReleaseDigest($digest, $secretKeyB64, base64_encode(sodium_crypto_sign_publickey($otherPair))),
        'mismatched public key accepted',
    );

    echo "sign-release-digest self-test OK\n";
}

// CLI entrypoint only when executed directly (the phpunit test requires this
// file and calls the functions above).
if (PHP_SAPI === 'cli' && isset($_SERVER['SCRIPT_FILENAME']) && realpath($_SERVER['SCRIPT_FILENAME']) === __FILE__) {
    try {
        if (($argv[1] ?? null) === '--self-test' && $argc === 2) {
            releaseSignerSelfTest();
            exit(0);
        }

        if ($argc !== 2) {
            fwrite(STDERR, "Usage: SIGNING_KEY=... php sign-release-digest.php <64-hex-sha256> | --self-test\n");
            exit(2);
        }

        // Fail-closed pairing: the tool refuses to sign unless the caller
        // supplies the expected public key (the release workflow guarantees
        // it and exits 1 when the repository variable is absent).
        // NOTE: compare against false explicitly — `?:` would silently drop
        // the non-empty value "0" and skip pairing validation.
        $expectedPublicKey = getenv('EXPECTED_PUBLIC_KEY');
        if (! is_string($expectedPublicKey) || $expectedPublicKey === '') {
            fwrite(STDERR, 'sign-release-digest: EXPECTED_PUBLIC_KEY is required — refusing to sign with an unpaired key.'."\n");
            exit(1);
        }
        $signature = signReleaseDigest(
            $argv[1],
            (string) getenv('SIGNING_KEY'),
            $expectedPublicKey,
        );
        echo $signature, PHP_EOL;
    } catch (Throwable $e) {
        fwrite(STDERR, 'sign-release-digest: '.$e->getMessage()."\n");
        exit(1);
    }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && php artisan test --filter=ReleaseSignerScriptTest`
Expected: PASS (4 tests).

- [ ] **Step 5: Lint and manual CLI check**

```bash
cd /Users/macbook/Developer/php/web-cms
php -l ops/scripts/sign-release-digest.php
KEYPAIR=$(php -r '$kp = sodium_crypto_sign_keypair(); echo base64_encode(sodium_crypto_sign_secretkey($kp)), " ", base64_encode(sodium_crypto_sign_publickey($kp));')
KEY=${KEYPAIR%% *}
PUB=${KEYPAIR##* }
DIGEST=$(php -r 'echo hash("sha256", "artifact");')
SIGNING_KEY="$KEY" EXPECTED_PUBLIC_KEY="$PUB" php ops/scripts/sign-release-digest.php "$DIGEST"   # prints base64 sig (exit 0)
SIGNING_KEY="$KEY" php ops/scripts/sign-release-digest.php "$DIGEST"; echo "exit=$?"               # expected: exit=1 (EXPECTED_PUBLIC_KEY missing)
SIGNING_KEY="$KEY" EXPECTED_PUBLIC_KEY="$(php -r '$kp = sodium_crypto_sign_keypair(); echo base64_encode(sodium_crypto_sign_publickey($kp));')" \
  php ops/scripts/sign-release-digest.php "$DIGEST"; echo "exit=$?"   # expected: exit=1 (key mismatch)
```

- [ ] **Step 6: Commit**

```bash
git add ops/scripts/sign-release-digest.php backend/tests/Unit/Ops/ReleaseSignerScriptTest.php
git commit -m "fix(release): extract artifact digest signing into verified, testable script"
```

---

### Task 2: Wire the workflow to the script

**Files:**
- Modify: `.github/workflows/release.yml:359-385` (Sign artifact digest step)
- Modify: `.github/workflows/backend.yml` (setup-php extensions at ~line 90; new self-test step after the PHPStan baseline ratchet step at ~line 140)

**Interfaces:**
- Consumes: Task 1 CLI contract (`sign-release-digest.php <64-hex>` with `SIGNING_KEY` / `EXPECTED_PUBLIC_KEY` env).
- Produces: release builds that fail their own step when the signature does not verify; PR CI that runs the signer self-test.

- [ ] **Step 1: Replace the sign step body in `release.yml`**

Replace the step at lines 359-385 with:

```yaml
      - name: Sign artifact digest
        shell: bash
        env:
          SIGNING_KEY: ${{ secrets.UPDATER_SIGNING_PRIVATE_KEY }}
          EXPECTED_PUBLIC_KEY: ${{ vars.UPDATER_RELEASE_SIGNING_PUBLIC_KEY }}
        run: |
          set -euo pipefail
          VERSION="${{ steps.version.outputs.version }}"
          SHA256="${{ steps.digest.outputs.sha256 }}"

          if [ -z "$SIGNING_KEY" ]; then
            echo "::error::UPDATER_SIGNING_PRIVATE_KEY is not set. Artifacts must be signed."
            exit 1
          fi

          if [ -z "$EXPECTED_PUBLIC_KEY" ]; then
            echo "::error::UPDATER_RELEASE_SIGNING_PUBLIC_KEY repository variable is not set — cannot verify key pairing."
            exit 1
          fi

          SIGNATURE=$(php ops/scripts/sign-release-digest.php "$SHA256")
          echo "$SIGNATURE" > "web-cms-$VERSION.tar.gz.sig"
          echo "✓ Signed artifact digest (post-sign verified): $SHA256"
```

- [ ] **Step 2: Add `sodium` to backend CI extensions**

In `.github/workflows/backend.yml` (~line 90), change:

```yaml
          extensions: pdo_sqlite, pdo_mysql, dom, gd, xml, zip, mbstring, intl, fileinfo
```

to:

```yaml
          extensions: pdo_sqlite, pdo_mysql, dom, gd, xml, zip, mbstring, intl, fileinfo, sodium
```

- [ ] **Step 3: Add the self-test step to `backend.yml`**

After the `PHPStan baseline ratchet` step (~line 147), add:

```yaml
      - name: Release signer self-test
        # Guards the release signing path: catches digest-validation and
        # post-sign verification regressions without touching any secret.
        run: php ../ops/scripts/sign-release-digest.php --self-test
```

(Job default `working-directory: backend` applies; `../ops/...` resolves to repo root.)

- [ ] **Step 4: Validate YAML locally**

```bash
cd /Users/macbook/Developer/php/web-cms
python3 -c "import yaml; yaml.safe_load(open('.github/workflows/release.yml')); yaml.safe_load(open('.github/workflows/backend.yml')); print('YAML OK')"
grep -n "sign-release-digest" .github/workflows/release.yml .github/workflows/backend.yml
grep -n "UPDATER_RELEASE_SIGNING_PUBLIC_KEY" .github/workflows/release.yml
```

Expected: `YAML OK`; both grep hits present.

- [ ] **Step 5: Commit**

```bash
git add .github/workflows/release.yml .github/workflows/backend.yml
git commit -m "fix(ci): sign release digest via verified script with key-pair check"
```

---

### Task 3: Fix the spec-drift gate pathspec

**Files:**
- Modify: `.github/workflows/backend.yml:171`

**Interfaces:** none.

- [ ] **Step 1: Prove the current gate is blind (baseline evidence)**

```bash
cd backend
cp storage/api-specs/openapi.json /tmp/openapi.json.probe-backup
trap 'cp /tmp/openapi.json.probe-backup storage/api-specs/openapi.json' EXIT
printf ' ' >> storage/api-specs/openapi.json
git diff --exit-code -- backend/storage/api-specs/openapi.json; echo "old-path exit=$?"   # expected: 0 (blind)
cp /tmp/openapi.json.probe-backup storage/api-specs/openapi.json
```

- [ ] **Step 2: Apply the one-line fix**

In `.github/workflows/backend.yml`, change line 171 from:

```yaml
          git diff --exit-code -- backend/storage/api-specs/openapi.json
```

to:

```yaml
          git diff --exit-code -- storage/api-specs/openapi.json
```

- [ ] **Step 3: Prove the fixed gate catches drift**

```bash
cd backend
cp storage/api-specs/openapi.json /tmp/openapi.json.probe-backup
trap 'cp /tmp/openapi.json.probe-backup storage/api-specs/openapi.json' EXIT
printf ' ' >> storage/api-specs/openapi.json
git diff --exit-code -- storage/api-specs/openapi.json; echo "fixed-path exit=$?"   # expected: 1 (catches)
cp /tmp/openapi.json.probe-backup storage/api-specs/openapi.json
git diff --exit-code -- storage/api-specs/openapi.json; echo "clean exit=$?"        # expected: 0 (clean tree)
```

- [ ] **Step 4: Commit**

```bash
git add .github/workflows/backend.yml
git commit -m "fix(ci): spec-drift gate pathspec was cwd-relative and never matched"
```

---

### Task 4: Wire the Survey policy guard

**Files:**
- Test: `backend/tests/Feature/Api/V1/Admin/SurveyCrudTest.php` (append test)
- Modify: `backend/app/Http/Controllers/Api/V1/Admin/SurveyController.php` (add constructor)
- Modify: `backend/app/Policies/SurveyPolicy.php:7-10` (docblock note)

**Interfaces:**
- Consumes: `AuthorizesRequests` trait already on the base `Controller`; `SurveyPolicy` methods (`viewAny`/`view`/`create`/`update`/`delete`/`deleteAny` → `AdminRole::isContentRole`).
- Produces: `authorizeResource(Survey::class, 'survey')` enforcement; unchanged tier semantics (both admin tiers retained).

- [ ] **Step 1: Write the failing test**

Append to `backend/tests/Feature/Api/V1/Admin/SurveyCrudTest.php`:

```php
    public function test_policy_denial_returns_403_on_destroy(): void
    {
        \Illuminate\Support\Facades\Gate::before(fn () => false);

        $survey = Survey::factory()->create();

        $this->actingAs($this->adminIt(), 'sanctum')
            ->deleteJson("/api/v1/admin/surveys/{$survey->id}")
            ->assertForbidden();

        $this->assertDatabaseHas('surveys', ['id' => $survey->id]);
    }
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && php artisan test --filter=test_policy_denial_returns_403_on_destroy`
Expected: FAIL — currently returns 204 (no authorization call) instead of 403.

- [ ] **Step 3: Wire the policy**

In `SurveyController`, add a constructor directly after the `EDUCATION_KEYS` constant:

```php
    public function __construct()
    {
        // Enforce SurveyPolicy on every resource action. Both admin tiers
        // remain authorized (see the policy); without this call the policy
        // is inert and future policy edits would silently do nothing.
        $this->authorizeResource(Survey::class, 'survey');
    }
```

- [ ] **Step 4: Note the wiring in the policy docblock**

In `backend/app/Policies/SurveyPolicy.php`, extend the class docblock:

```php
/**
 * Surveys: both admin tiers manage (routes/api.php has no extra
 * role middleware on surveys CRUD).
 *
 * Wired via authorizeResource() in SurveyController (2026-09-19) — edits to
 * this policy now take effect. Survey deletes remain permanent (no
 * SoftDeletes on the model); revisit only as a product decision.
 */
```

- [ ] **Step 5: Run the full survey test class**

Run: `cd backend && php artisan test --filter=SurveyCrudTest`
Expected: all tests PASS, including the new 403 test and the existing `test_staff_humas_can_crud_surveys`.

- [ ] **Step 6: Style + commit**

```bash
cd backend && ./vendor/bin/pint app/Http/Controllers/Api/V1/Admin/SurveyController.php app/Policies/SurveyPolicy.php tests/Feature/Api/V1/Admin/SurveyCrudTest.php
cd .. && git add backend/app/Http/Controllers/Api/V1/Admin/SurveyController.php backend/app/Policies/SurveyPolicy.php backend/tests/Feature/Api/V1/Admin/SurveyCrudTest.php
git commit -m "fix(api): enforce SurveyPolicy via authorizeResource (guard was inert)"
```

---

### Task 5: Full verification, rollout, and plan archive

**Files:** none (verification only)

- [ ] **Step 1: Full backend suite (the project gate)**

Run: `cd backend && composer test`
Expected: preflight + all tests PASS. (Deletes `bootstrap/cache/*.php` — run when no dev server is mid-request.)

- [ ] **Step 2: Static analysis on touched PHP**

Run: `cd backend && ./vendor/bin/phpstan analyse --no-progress`
Expected: no new errors.

- [ ] **Step 3: Operator rollout (blocking for the next release — human action)**

1. Add repository **variable** `UPDATER_RELEASE_SIGNING_PUBLIC_KEY` (GitHub → Settings → Secrets and variables → Actions → Variables tab) with the exact value of production's `UPDATER_RELEASE_SIGNING_PUBLIC_KEY` (`backend/config/updater.php:46` consumer).
2. Confirm the variable exists before the next tag/dispatch; the release workflow now fails without it (by design).
3. Trigger a draft release via `workflow_dispatch` (draft=true, prerelease=true), download the `.sig`, and verify it against the artifact with the public key — the empty-string regression must not reproduce. Delete the draft afterward.

- [ ] **Step 4: Archive the plan (repo convention)**

```bash
cd /Users/macbook/Developer/php/web-cms
ops/scripts/archive-plan.sh plan-remediation-2026-09-19.md   # git mv stages both sides (add + delete)
git status --short                                           # expect: R  plan-remediation-2026-09-19.md -> docs/archive/<date>/plan-remediation-2026-09-19.md
git commit -m "docs: archive completed remediation plan"
```

## Out of scope (deferred to follow-up plans)

- P1 updater coverage gate (measure `packages/updater/src`, then roster + floor).
- P3 wire-type conformance expansion (spec fixes + minimal assertion set).
- P2 admin UI shell extraction (list-page + resource-form + delete dialog).
- P5 hygiene: shellcheck CI job, `.env` parsing in `env-validator.sh`, `mysql-health-check.sh` argv fix, bootstrap guard alignment, `assert()` → explicit checks.
- P6 updater package seams (contracts + service provider).
- P8 pagination clamp in `CaseStatisticController:44`.

## Self-review

- **Coverage:** signing fix covered by Tasks 1-2 (script + tests + workflow + self-test CI + operator variable); spec-drift fix by Task 3 (proven both ways); survey guard by Task 4 (failing test → wiring → green). Rollout and archival in Task 5. Deferred audit items explicitly listed.
- **Placeholders:** none — every step has exact code, commands, and expected results.
- **Type consistency:** `signReleaseDigest` signature identical in script, test, and CLI usage; `EXPECTED_PUBLIC_KEY` env name matches both workflow env and script `getenv`; `authorizeResource(Survey::class, 'survey')` parameter matches the `{survey}` route binding.
