# Homepage Slider Verification

## Step 0 Baseline: 2026-10-26 (refreshed after remediation integration)

Status at baseline capture: **C-02 approval pending**. C-01 passed on refreshed
evidence, and dependency-audit gates were green after remediation integration.
The operator later approved the bounded inspector under plan revision 1.4;
current implementation and verification status appears below.

### Integration, 2026-10-26

- `feature/dependency-security-remediation` (commits `d4113f4d`, `ec64c955`)
  was merged into `feature/homepage-slider` at merge commit `f9b32ecf`.
- The checkout carried parallel uncommitted slider E2E scaffolding
  (Playwright/Browserbase, plan v1.4 edits). It was preserved by first
  committing it as `da793667`, then merging.
- Post-merge tooling separation: `eslint.config.mjs` ignores `e2e/**` (the
  react-hooks plugin misreads Playwright's fixture `use`), and
  `vitest.config.ts` excludes `e2e/*.spec.ts` (commit `a1d212b8`).
- Backend dependencies were reinstalled from the merged lockfile. At this
  integration checkpoint, no slider application code had been written.

### Refreshed Baseline Evidence (post-merge, this checkout)

| Check | Actual result | Gate |
| --- | --- | --- |
| Frontend full suite with V8 coverage | 149 files, 1,463 tests passed | PASS |
| Frontend line coverage | 77.72% (5,081/6,537) | PASS 75% floor; misses 80% target |
| Frontend branch coverage | 68.85% (4,216/6,123) | Misses 75% target; no branch hard floor |
| Backend full suite with PCOV coverage | 1,516 tests, 8,209 assertions passed; duration 147.13s; `--min=75` gate enforced | PASS |
| Backend Unit suite, coverage disabled | 186 tests passed; wall time 2.97s | PASS |
| npm full and production audits | 0 vulnerabilities, both exit 0 | PASS |
| Composer installed and locked audits | No advisories, both exit 0 | PASS |
| Frontend lint and typecheck | PASS after e2e tooling separation | PASS |

### Checkout and Environment at Baseline Snapshot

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
- Refreshed search after the remediation merge: the only content-sniffing seam
  in `backend/app` remains `finfo` MIME detection inside the gated WordPress
  importer. GD (`gd`) and `exif` are loaded, Imagick is not. Neither GD nor
  `getimagesize` exposes APNG/animated-WebP frame information, so no existing
  capability can confirm static status. C-02 stays BLOCKED pending decision.

### C-02 Feasibility Note (advisory, awaiting decision)

A pure-PHP chunk-header inspector (application code, no new package) can
establish the required evidence deterministically: PNG static = signature plus
chunks with no `acTL`; WebP static = `RIFF/WEBP` with no `ANMF` chunk and, when
`VP8X` is present, its animation flag clear; truncated or malformed structure =
indeterminate = reject with the existing 422 envelope. JPEG keeps ordinary
validation. This is below the 100-LOC scale and unit-testable with byte
fixtures, but it is new inspection code beyond existing capabilities, so it
needs the explicit scope decision the plan requires.

## Current Status: Packet 1D Verified

The C-02 decision is resolved. Commit `07d941f9` added the approved bounded
PNG/WebP inspector, and commit `c278d97a` hardened malformed-container
rejection. Slice 1A storage is committed as `18bce2db`. Slice 1B API code, tests,
and refreshed plan evidence are committed on `feature/homepage-slider` after
final review (`e7519cf1`). Supplemental Packet 1A regression tests and evidence
are committed in the test-only follow-up changeset. Read-only security/spec
review found no gaps and one low-severity disk-read failure bug, now fixed and
regression-tested.

Slice 1C adds the signed public homepage section, audit/cache observer
registration, and public/admin wire types. Its contract and snapshot tests pass;
final read-only review found no blocking issues. No remote push, release, or
deployment has occurred.

Packet 1C is committed as `05a224ba`. The user-authorized checkpoint is saved in
`instructions/memory.instructions.md` and committed separately as `2e92247`.
Packet 1D now maps the section into the homepage view model with safe legacy
URL handling and rollout defaults. Its code and evidence form the verified local
commit; no push is authorized.

### Slice 1B Verification Evidence

| Check | Actual result | Gate |
| --- | --- | --- |
| `php artisan test --filter=HomepageSlideCrudTest` | 12 tests / 138 assertions passed | PASS |
| `php artisan test --filter=HomepageSlide` | 16 tests / 150 assertions passed | PASS |
| Full backend suite, coverage disabled | 1,550 tests / 8,398 assertions passed; 107.54s | PASS |
| Pint, dirty files | Passed | PASS |
| PHPStan, default memory | Crashed at configured 128 MB limit | Environment limit; rerun with explicit memory |
| PHPStan, `--memory-limit=1G` | No errors | PASS |
| `php artisan route:list --path=homepage-slides` | Exactly index, store, and show routes | PASS |
| `git diff --check` | No whitespace errors | PASS |

No coverage run was performed for the changed code. The full-suite result above
does not replace the later plan-required coverage gate. No remote push, release,
or deployment has occurred.

### Review Finding and Regression

The reviewer verified Slice 1B against plan packet 1B and spec Sections 4-5.
The public storage disk has `throw=false`, so `get()` may return `null` after
`exists()` succeeds; the old code passed that value to the inspector and
returned HTTP 500. A new HTTP test reproduced 500 before the fix. The request
now returns a `media_file_id` validation error with HTTP 422, and the test passes.
The animated-WebP API fixture now contains a valid 10-byte `VP8X` chunk, so it
proves animation rejection instead of only malformed-container rejection.

The reviewer also noted timestamp formatting differs from one neighboring
resource and an empty CTA URL may use a less-specific error message. Neither
changes endpoint behavior or the agreed wire type; timestamp output will be
pinned by the later OpenAPI contract packet.

### Packet 1A Acceptance Follow-Up

| Check | Actual result | Gate |
| --- | --- | --- |
| `php artisan test --filter=HomepageSlideSchemaTest` | 6 tests / 23 assertions passed | PASS |
| Full backend suite, coverage disabled | 1,552 tests / 8,409 assertions passed; 117.69s | PASS |
| Pint, dirty files | Passed | PASS |
| PHPStan, `--memory-limit=1G` | No errors | PASS |

The test directly requires the anonymous migration and calls `up()` / `down()`
on a disposable SQLite connection. It proves rollback and reapply preserve the
referenced media table and an unrelated row, then restores the original default
connection in `finally`. A separate persisted-field test reloads the slide
from the database and checks all content fields.

### Slice 1C Verification Evidence

| Check | Actual result | Gate |
| --- | --- | --- |
| `HomepageSliderContractTest` + `PublicWireShapeSnapshotTest` | 22 tests / 472 assertions passed | PASS |
| Full backend suite, coverage disabled | 1,557 tests / 8,450 assertions passed; 119.96s | PASS |
| Pint, dirty files | Passed | PASS |
| PHPStan, `--memory-limit=1G` | No errors | PASS |
| `cd frontend && npm run typecheck` | Passed | PASS |
| `git diff --check` | No whitespace errors after final review | PASS |

The contract pins default and configured playback settings, exact public item
keys and types, public raster eligibility, soft-deleted media exclusion, stable
ordering, cache refresh after an Admin IT write, audit logging, and required
signature enforcement. No coverage run was performed for changed code; the
plan-required coverage gate remains for the later integrated verification.
Final review confirmed the nullable-relation guard covers a hard-delete race
between slide selection and eager loading. Media-restore cache invalidation is
explicitly deferred to Packet 4A, which already includes the restore scenario.

### Packet 1D Verification Evidence

| Check | Actual result | Gate |
| --- | --- | --- |
| RED | Missing mapper import first; minimal defaults-only seam then produced 37 expected failures / 3 passes | Confirmed missing item mapping and composition |
| Dedicated `homepage-slider.test.ts` | 40 tests passed | PASS |
| Mapper regression set | 4 files / 72 tests passed | PASS |
| Full frontend suite | 150 files / 1,503 tests passed; 31.28s | PASS |
| `npm run typecheck` | Passed | PASS |
| Targeted ESLint and `npm run lint` | Passed | PASS |
| `npm run build:validation` | Passed; validation-only prerender fixture gate | PASS, not a release artifact |
| `npm run check:client-boundary` | 160 static files scanned; no transport/HMAC/secret markers | PASS |
| `npm run check:isr-manifest` | Source classification and prerender inventory consistent | PASS |

Tests exercise the real public-media resolver with distinct public and CMS API
origins. They pin null/missing section defaults, empty configured sections,
preserved alt/text/order/CTA, public-media URL shapes, unsafe legacy CTA removal,
invalid image exclusion, and homepage composition without replacing the banner.
Vitest emitted its existing native-config-loader advisory; no suppression or
configuration change was added. No new coverage measurement or browser check
was performed for this data-only packet. Later integrated gates remain required.
Independent review found no scoped defects. A candidate restriction on `..`
path segments was not adopted: the approved CTA contract permits same-site
root-relative paths and does not require a `/storage/` boundary. Existing media
resolver behavior was preserved; shared helper hardening is outside Packet 1D.

### Next Action

1. Continue with the separate Packet 1E UI work. Do not push.
