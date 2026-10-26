# Homepage Slider Verification

## Step 0 Baseline: 2026-10-26

Status: **BLOCKED before Slice 1**. No homepage slider application code or
feature tests have been written. Coverage start gate C-01 passes, but C-02
inspection capability is not established and dependency audits are not green.

### Checkout and Environment

- Branch: `feature/homepage-slider`.
- HEAD: `505d5a64da78fd09045cdc706e143dd22dccc296`.
- Plan: version 1.3, uncommitted.
- Existing uncommitted documentation: plan revision, clarification report, and project memory checkpoint. These were preserved.
- PHP: 8.3.35; PCOV: 1.0.12; SQLite in-memory backend tests.
- Machine: Apple M1 Pro, arm64; Node: v24.17.0; npm: 12.0.2.
- No listener was found on local ports 8000 or 3000 before the runs.
- No cached Laravel `bootstrap/cache/config.php` was present. Coverage runs did not invoke the cache-deleting Composer preflight or `optimize:clear`.

### Measured Results

| Check | Actual result | Gate |
| --- | --- | --- |
| Frontend full suite with V8 coverage | 145 files, 1,433 tests passed; exit 0; duration 31.76s | PASS |
| Frontend line coverage | 77.37% (4,963/6,414) | PASS 75% floor; misses 80% target |
| Frontend branch coverage | 68.08% (4,105/6,029) | Misses 75% target; no branch hard floor specified |
| Backend full suite with PCOV coverage | 1,516 tests passed, 8,209 assertions; exit 0; duration 150.89s | PASS |
| Backend line coverage | 87.4%, reported by Collision | PASS 75% floor and 85% target |
| Backend Unit suite, coverage disabled | 186 tests passed, 570 assertions; exit 0; wall time 4.40s | PASS <30.0s floor and <10.0s target |
| Frontend API-type check | Committed frontend spec and generated types match; exit 0 | PASS for this check only |
| Composer audit | Three advisories; exit 1 | FAIL existing audit gate |
| npm full dependency audit | Five moderate, four high, one critical; exit 1 | FAIL |
| npm production dependency audit | One critical, affecting Next.js; exit 1 | FAIL |
| C-02 static PNG/WebP inspection | Existing authoritative inspection seam not established | BLOCKED |
| Backend OpenAPI regeneration/drift | Not executed during this baseline work | NOT VERIFIED |
| MySQL suite, application lint/typecheck/build/browser checks | Not executed during this baseline work | NOT VERIFIED |

### Successful Baseline Commands

From `frontend/`:

```bash
npm run test -- --coverage
npm run check:api-types
npm audit --audit-level=high
npm audit --omit=dev --audit-level=high
```

The audit commands completed but failed their gates; they are not passing checks.

From `backend/`:

```bash
APP_ENV=testing APP_URL=http://localhost DB_CONNECTION=sqlite DB_DATABASE=:memory: DB_URL= CACHE_STORE=array SESSION_DRIVER=array UPDATER_ENABLED=false php -d memory_limit=1G -d pcov.enabled=1 artisan test --coverage --min=75
/usr/bin/time -p env APP_ENV=testing APP_URL=http://localhost DB_CONNECTION=sqlite DB_DATABASE=:memory: DB_URL= CACHE_STORE=array SESSION_DRIVER=array UPDATER_ENABLED=false XDEBUG_MODE=off php -d pcov.enabled=0 artisan test --testsuite=Unit
composer audit --no-interaction
```

Environment overrides applied to these processes only. No `.env`, test
configuration, source include/exclude, threshold, or dependency file changed.

### Coverage Tooling Failures and Recovery

1. Initial backend coverage run exceeded a 120-second tool timeout. It did not produce a usable completion result.
2. Second run allowed 600 seconds: all 1,516 tests passed in 148.89s, but the Artisan coverage report load exhausted its 128 MB memory limit. Exit 255; this run was not a passing coverage gate.
3. Mandatory loop-breaker returned `is_stuck=0.62` and recommended `fresh-approach`. Source inspection of Collision's `Coverage::report()` established that Artisan loads the serialized report after the test process finishes.
4. A fresh full run set the parent PHP process memory limit to 1 GB using `-d memory_limit=1G`. Tests and the unchanged 75% coverage gate passed. No vendor or repository configuration was edited.

### Dependency Audit Findings

Registry-reported findings below are baseline audit evidence, not an independent
exploitability assessment. No automatic dependency fixes were run.

- Production npm audit reports critical advisories against installed Next.js 16.3.8: `GHSA-2464-fhr4-w9xw`, `GHSA-p3m5-59mp-jv5r`, and `GHSA-673q-mjm6-r5xr`.
- Full npm audit also reports high findings for `body-parser`, `undici`, `zod`, and its dependent `shadcn` package. Moderate findings involve Vitest tooling, `fast-uri`, and `ip-address`.
- Composer reports `filament/filament` advisory `PKSA-cnr1-6g7k-bp3d` as medium, plus `symfony/http-foundation` advisory `PKSA-xmwy-rmx5-m7h4` and `symfony/yaml` advisory `PKSA-xz3r-9gp4-4m1z` with empty severity fields. Empty severities are unknown, not evidence of low severity.
- Dependency remediation requires separate approval under this plan. Do not run `npm audit fix`, edit lockfiles, or waive failed gates as slider implementation.

### C-02 Capability Evidence and Stop Condition

- `backend/app/Models/MediaFile.php` stores MIME, size, disk, path, and editable metadata. Its image predicate checks the MIME prefix; it does not establish frame count or static PNG/WebP status.
- `backend/app/Services/Media/Actions/MediaUploadAction.php` sniffs MIME and PDF prefix but does not inspect PNG/WebP animation structure or store authoritative static-image status.
- Searching `backend/app` for animation markers, frame-count inspection, Imagick, and common image inspection calls found no matching inspection seam. The PHP CLI does not load Imagick.
- This evidence does not prove that every possible vendor capability is absent. It establishes that no reusable authoritative application seam has been verified. C-02 remains BLOCKED, not silently satisfied by MIME validation or library presence.
- Stop before application edits. Obtain an explicit feasibility/scope decision for a bounded inspection seam and its tests, or provide evidence of an existing suitable seam. Do not reject all PNG/WebP as a substitute for implementing the approved supported formats.

## Next Action

1. Obtain separate approval for dependency-security remediation and resolve the failed audit gates through that bounded workstream.
2. Resolve C-02 capability and reflect any additional inspection implementation/test files in the plan before editing application code.
3. Commit approved planning artifacts only with explicit authorization; the current planning base does not yet contain plan v1.3 or the clarification report.
4. Recheck relevant baselines after remediation, then resume the approved TDD packets. No code, migration, package update, release, deployment, or remote push was performed by Step 0.
