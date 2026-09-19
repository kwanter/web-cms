# Updater Coverage Visibility & Roster — Implementation Plan

> **For agentic workers:** REQUIRED: Use subagent-per-task execution (recommended) or the plans skill execute mode, task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Make updater test coverage visible and enforceable without a numeric floor: (1) a roster architecture test that fails when any `packages/updater/src` class has zero test references and is not explicitly listed as known debt, and (2) a report-only CI step that prints line coverage for `packages/updater/src` so the numeric floor can be pinned from a real baseline in a follow-up.

**Architecture:** The updater (12,340 LOC, 51 files) sits outside the phpunit coverage source (`backend/phpunit.xml` includes only `app/`), so the CI floor `--min=71` measures nothing for the subsystem with the largest trust surface. This plan adds a coarse, deterministic roster test (regex word-boundary reference scan over `backend/tests`) plus a dedicated `phpunit-updater.xml` config used by a report-only CI step. No floor is asserted yet — pinning it requires one CI run to measure the baseline (deferred, see Out of scope).

**Tech Stack:** PHP 8.3+, PHPUnit 11 (Laravel runner in CI), GitHub Actions, sealed updater package `web-cms/updater`.

**Sources:** Audit 2026-09-19 (P1 deep-dive: per-class coverage map; 13 classes with zero direct test references; Option C recommended now, Option B after measurement).

## Global Constraints

- PHP 8.3+, Laravel 12; no new Composer/npm dependencies.
- This plan branches from `master` as `feature/updater-coverage-2026-09-19`. The separate branch `feature/remediation-2026-09-19` is unmerged and independent — do not touch it.
- Never run `php artisan optimize:clear`. `composer test` deletes `bootstrap/cache/*.php` (do not run while a dev server is mid-request).
- Local environment notes: `php` may not be on PATH in some shells (use `/opt/homebrew/bin/php` if a bare `php` fails); PHPStan needs `-d memory_limit=1G` (as in CI); no local coverage driver (xdebug/pcov) — coverage output only materializes in CI.
- The roster classifier is intentionally coarse: a word-boundary regex over all test file contents (comments count as references). Documented in the test docblock.
- Conventional commits; stage specific files only.

## Pre-flight facts (verified 2026-09-19)

- `backend/phpunit.xml`: `<source><include><directory>app</directory></include></source>`; testsuites `Unit` (tests/Unit) and `Feature` (tests/Feature); a `<php>` env block that must be preserved in any variant config (APP_KEY, SQLite memory, test secrets, `PUBLIC_DISK_ROOT`, `WORDPRESS_IMPORT_ENABLED`).
- Coverage gate: `backend.yml` PHPUnit step runs `php artisan test --coverage --min=71` — applies to `app/` only.
- 13 updater classes have zero direct test references (audit): `V2/BackendProbe.php`, `V2/Phases/{ActivatePhase,IdentityAssertions,ManifestReader,OperationContext,OperationPersistence,ReconcilePhase,RenameBoundary,RollbackPhase,StagePhase,VerifyPhase}.php`, `V2/Support/TreeOps.php`, `V2/Phases/PostRenameAction.php`.
- Updater test inventory: 32 files / 9,901 LOC under `backend/tests/Unit/Updater` and `backend/tests/Feature/Updater`.
- Existing guards in the same style: `backend/tests/Unit/Updater/UpdaterLocRatchetTest.php` (plain `PHPUnit\Framework\TestCase`, `dirname(__DIR__, 3).'/../packages/updater/src'` path pattern).
- `vendor/bin/phpunit -c <config>` executes fine locally (verified; only coverage needs a driver).

## File Structure

- Create: `backend/tests/Unit/Updater/UpdaterCoverageRosterTest.php` — the roster guard.
- Create: `backend/phpunit-updater.xml` — updater-scoped config (source = `../packages/updater/src`).
- Modify: `.github/workflows/backend.yml` — add report-only updater coverage step after the PHPUnit step.

---

### Task 0: Branch + baseline

**Files:** none

- [ ] **Step 1: Create the branch off master**

```bash
cd /Users/macbook/Developer/php/web-cms
git checkout master
git checkout -b feature/updater-coverage-2026-09-19
git branch --show-current   # expected: feature/updater-coverage-2026-09-19
```

- [ ] **Step 2: Baseline the updater suites (execution only, no coverage)**

```bash
cd backend
vendor/bin/phpunit -c phpunit.xml tests/Unit/Updater
vendor/bin/phpunit -c phpunit.xml tests/Feature/Updater
```

Expected: both PASS. Record the test counts — the numbers are the baseline for later comparison.

---

### Task 1: Roster test

**Files:**
- Create: `backend/tests/Unit/Updater/UpdaterCoverageRosterTest.php`

**Interfaces:**
- Consumes: nothing.
- Produces: `UpdaterCoverageRosterTest::KNOWN_WITHOUT_DIRECT_REFS` (list of `packages/updater/src`-relative paths) — the documented debt list later plans pay down.

- [ ] **Step 1: Write the test**

Create `backend/tests/Unit/Updater/UpdaterCoverageRosterTest.php`:

```php
<?php

declare(strict_types=1);

namespace Tests\Unit\Updater;

use PHPUnit\Framework\TestCase;

/**
 * Coverage roster for the sealed updater (audit 2026-09-19, P1).
 *
 * Every class file under packages/updater/src must be referenced by at least
 * one file under backend/tests, or be explicitly listed below as known debt.
 * A NEW class with zero test references fails this test until it either gets
 * a test or is documented as debt here with an audit note.
 *
 * Classifier is intentionally coarse: a word-boundary regex over all test
 * file contents. Comments count as references.
 */
final class UpdaterCoverageRosterTest extends TestCase
{
    /**
     * Known debt (audit 2026-09-19): updater classes with zero direct
     * references in backend/tests. They execute only through the sandbox
     * feature suite. Pay down by adding direct tests and removing entries;
     * do not add new entries without an audit note.
     */
    private const KNOWN_WITHOUT_DIRECT_REFS = [
        'V2/BackendProbe.php',
        'V2/Phases/ActivatePhase.php',
        'V2/Phases/IdentityAssertions.php',
        'V2/Phases/ManifestReader.php',
        'V2/Phases/OperationContext.php',
        'V2/Phases/OperationPersistence.php',
        'V2/Phases/PostRenameAction.php',
        'V2/Phases/ReconcilePhase.php',
        'V2/Phases/RenameBoundary.php',
        'V2/Phases/RollbackPhase.php',
        'V2/Phases/StagePhase.php',
        'V2/Phases/VerifyPhase.php',
        'V2/Support/TreeOps.php',
    ];

    public function test_every_updater_class_is_referenced_by_tests_or_listed_as_known_debt(): void
    {
        $repoRoot = dirname(__DIR__, 3).'/..';
        $srcDir = $repoRoot.'/packages/updater/src';

        $this->assertDirectoryExists($srcDir);

        $testCorpus = $this->testCorpus($repoRoot.'/backend/tests');

        $unlisted = [];
        foreach ($this->phpFiles($srcDir) as $file) {
            $relative = str_replace($srcDir.'/', '', $file);
            $class = pathinfo($file, PATHINFO_FILENAME);

            $referenced = preg_match('/\b'.preg_quote($class, '/').'\b/', $testCorpus) === 1;

            if (! $referenced && ! in_array($relative, self::KNOWN_WITHOUT_DIRECT_REFS, true)) {
                $unlisted[] = $relative;
            }
        }

        $this->assertSame([], $unlisted, "Updater classes with zero test references:\n - "
            .implode("\n - ", $unlisted)
            ."\nAdd a test, or list them in KNOWN_WITHOUT_DIRECT_REFS with an audit note.");
    }

    public function test_known_debt_list_has_no_stale_entries(): void
    {
        $repoRoot = dirname(__DIR__, 3).'/..';
        $srcDir = $repoRoot.'/packages/updater/src';

        foreach (self::KNOWN_WITHOUT_DIRECT_REFS as $relative) {
            $this->assertFileExists(
                $srcDir.'/'.$relative,
                "Stale known-debt entry: {$relative} no longer exists — remove it from the list.",
            );
        }
    }

    /** @return list<string> */
    private function phpFiles(string $dir): array
    {
        $files = [];
        $iterator = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator($dir, \FilesystemIterator::SKIP_DOTS)
        );
        foreach ($iterator as $file) {
            if ($file->getExtension() === 'php') {
                $files[] = $file->getPathname();
            }
        }
        sort($files);

        return $files;
    }

    /**
     * All test sources except this roster itself — otherwise the debt list
     * below would count as references and the test could never fail.
     */
    private function testCorpus(string $testsDir): string
    {
        $corpus = '';
        foreach ($this->phpFiles($testsDir) as $file) {
            if (basename($file) === 'UpdaterCoverageRosterTest.php') {
                continue;
            }
            $corpus .= (string) file_get_contents($file)."\n";
        }

        return $corpus;
    }
}
```

- [ ] **Step 2: Run it**

Run: `cd backend && /opt/homebrew/bin/php artisan test --filter=UpdaterCoverageRosterTest`

Expected: **PASS** if the audit's 13-class gap list is complete. If the run lists extra unlisted classes, add them to `KNOWN_WITHOUT_DIRECT_REFS` (alphabetical) in the same commit and mention the additions in the commit body. If it passes but any of the 13 entries turns out NOT to be a gap (i.e. referenced), remove that entry — the list must reflect the classifier's real output.

- [ ] **Step 3: Prove the guard fails on a new untested class (temporary)**

```bash
cd /Users/macbook/Developer/php/web-cms
cat > packages/updater/src/V2/RosterProbe.php <<'PHP'
<?php

declare(strict_types=1);

namespace WebCms\Updater\V2;

final class RosterProbe {}
PHP
cd backend && /opt/homebrew/bin/php artisan test --filter=UpdaterCoverageRosterTest 2>&1 | tail -6
cd .. && rm packages/updater/src/V2/RosterProbe.php
```

Expected: **FAIL** listing `V2/RosterProbe.php`; after deleting the probe the next run passes again. (This proves the guard actually guards.)

- [ ] **Step 4: Commit**

```bash
git add backend/tests/Unit/Updater/UpdaterCoverageRosterTest.php
git commit -m "test(updater): coverage roster — no new class without a test reference"
```

---

### Task 2: Updater-scoped config + CI visibility step

**Files:**
- Create: `backend/phpunit-updater.xml`
- Modify: `.github/workflows/backend.yml` (insert after the `PHPUnit` step, before `API spec drift check`)

**Interfaces:**
- Consumes: Task 1's branch state (no code dependency).
- Produces: `backend/phpunit-updater.xml` — usable as `vendor/bin/phpunit -c phpunit-updater.xml`; the report that the follow-up floor plan reads.

- [ ] **Step 1: Create `backend/phpunit-updater.xml`**

Copy `backend/phpunit.xml` verbatim, then change exactly two blocks:

```xml
    <testsuites>
        <testsuite name="Updater">
            <directory>tests/Unit/Updater</directory>
            <directory>tests/Feature/Updater</directory>
        </testsuite>
    </testsuites>
    <source>
        <include>
            <directory>../packages/updater/src</directory>
        </include>
    </source>
```

Keep the `bootstrap`, `colors`, and the entire `<php>` block identical to `phpunit.xml` (APP_KEY, SQLite `:memory:`, test secrets, `PUBLIC_DISK_ROOT`, `WORDPRESS_IMPORT_ENABLED=true`, etc.). Do not change any env values.

- [ ] **Step 2: Run the scoped suite locally (execution; coverage needs a driver and stays CI-only)**

Run: `cd backend && vendor/bin/phpunit -c phpunit-updater.xml`
Expected: all tests PASS (same count as the two baseline runs from Task 0 combined).

- [ ] **Step 3: Add the report-only CI step**

In `.github/workflows/backend.yml`, after the `PHPUnit` step (the one ending with `run: php artisan test --coverage --min=71`) and before `API spec drift check`, insert:

```yaml
      - name: Updater coverage (visibility, no floor yet)
        # Report-only: prints line coverage for packages/updater/src, the
        # subsystem with the largest trust surface and no coverage gate.
        # Once the first CI run reports the baseline number, a follow-up
        # pins it with --min as a ratchet. Runs once (sqlite leg only) —
        # coverage is driver-costly and does not vary by DB.
        if: matrix.db == 'sqlite'
        run: vendor/bin/phpunit -c phpunit-updater.xml --coverage-text
```

- [ ] **Step 4: Validate the workflow YAML**

```bash
cd /Users/macbook/Developer/php/web-cms
ruby -ryaml -e 'YAML.load_file(".github/workflows/backend.yml"); puts "YAML OK"'
grep -n "phpunit-updater.xml" .github/workflows/backend.yml
```

Expected: `YAML OK`; one grep hit.

- [ ] **Step 5: Commit**

```bash
git add backend/phpunit-updater.xml .github/workflows/backend.yml
git commit -m "ci(updater): report packages/updater/src coverage on every backend run"
```

---

### Task 3: Full verification + archive

**Files:** none (verification only)

- [ ] **Step 1: Full backend gate**

```bash
cd backend
export PATH="/opt/homebrew/bin:$PATH"
composer test
```

Expected: everything PASS, including the new roster test (full suite previously: 1029 passed, 1 skipped).

- [ ] **Step 2: Static analysis**

```bash
cd backend
/opt/homebrew/bin/php -d memory_limit=1G vendor/bin/phpstan analyse --no-progress
```

Expected: `[OK] No errors`.

- [ ] **Step 3: Archive the plan (repo convention)**

```bash
cd /Users/macbook/Developer/php/web-cms
ops/scripts/archive-plan.sh plan-updater-coverage-2026-09-19.md
git status --short    # expect: R  plan-updater-coverage-2026-09-19.md -> docs/archive/<date>/...
git commit -m "docs: archive completed updater coverage plan"
```

## Out of scope (deferred — do not include)

- **Numeric floor (`--min`) for updater coverage** — requires the first CI run of Task 2's step; follow-up plan pins `floor = measured − headroom` (mirroring the app floor's "measured − 10" convention) and adds it to the step.
- **Direct tests for the 13 known-debt classes** — separate test-writing plans, pay down the list incrementally.
- **P2 admin UI extraction, P3 wire-type conformance, P5 ops hygiene, P6 updater seams** — separate plans per the audit.

## Self-review

- **Coverage:** roster guard (Task 1) is fully local and proves both directions (fails on new untested class; passes after removal). Visibility step (Task 2) is report-only by design — no floor number is guessed. Full gate + archive in Task 3. Deferred items explicitly listed.
- **Placeholders:** none — every step has exact code, commands, and expected results. The one empirical outcome (extra gap classes on first run) has an explicit contingency instruction.
- **Type consistency:** roster paths are `packages/updater/src`-relative and validated against the real directory; the `dirname(__DIR__, 3).'/..'` pattern matches `UpdaterLocRatchetTest`; `phpunit-updater.xml` source path `../packages/updater/src` is relative to `backend/` (config file location).
