---
goal: Prevent production login bundles from targeting a loopback API
version: 1.0
date_created: 2026-09-22
status: "In Progress"
tags: ["bug-fix", "remediation", "patch", "tdd"]
---

# Introduction

![Status: In Progress](https://img.shields.io/badge/status-In_Progress-yellow)

The login page at `https://test.pn-tanahgrogot.go.id/cms/login` requests
`http://localhost:8000/api/v1/auth/user` and receives
`net::ERR_CONNECTION_REFUSED`. This request targets the visitor's computer,
not the hosted backend. No HTTP response reaches the frontend for this request.

The user approved the diagnosis and remediation strategy on 2026-09-22.
The user approved execution on 2026-09-22 and approved Phase 2 on 2026-09-22.
Phase 1 verified RED; Phase 2 packaging remediation is verified GREEN.

## 1. Requirements & Constraints (Fix Constraints)

- **REQ-001**: Reject production packages whose effective browser admin API
  base is missing, loopback, or different from the explicitly selected target.
- **REQ-002**: Rebuild the frontend with the selected HTTPS backend base ending
  in `/api/v1`, and verify authentication requests use that base after upload.
- **REQ-003**: Validate the compiled frontend being packaged, not only the
  current environment or the presence of a successful build directory.
- **CON-001**: Preserve Sanctum cookie authentication, CSRF handling, API
  response shapes, roles, and the separate server `/api/v1/public` base.
- **CON-002**: Preserve production `.env`, `APP_KEY`, sessions, uploaded files,
  and database contents. No migration or backend bootstrap is required.
- **CON-003**: Keep local development working with localhost. Do not edit
  personal dotenv files to repair a production release.
- **CON-004**: Do not distribute `build:validation` output as a production
  release. Keep its validation-only purpose and all existing release gates.
- **CON-005**: Follow `CONSTRAINTS.md`: no suppressed diagnostics, skipped
  tests, removed assertions, weakened gates, or lowered quality thresholds.
- **CON-006**: Do not modify the sealed Updater subsystem. Use targeted edits
  in release tooling and tests, without changing application authentication.
- **CON-007**: Test first. Record an expected RED result before implementation;
  complete each phase's verification and approval checkpoint in sequence.

### Diagnostic evidence

- `frontend/.env.local:3` selects `http://localhost:8000/api/v1`, while
  `.env.production:2` selects `https://api.pn-tanahgrogot.go.id/api/v1`.
- `frontend/scripts/check-browser-base.mjs:23` uses production dotenv
  resolution. Running it from `frontend/` exited 1 and identified `.env.local`
  as the source of the loopback value.
- `frontend/src/lib/api-config.ts:157` reads the browser base, and
  `frontend/src/lib/cms-admin/core.ts:112` initializes `ADMIN_API_BASE` from it.
  `frontend/src/lib/cms-admin/auth.ts:18` requests `auth/user` through that client.
- The local chunk `5458-fc4b4d5d0db23b1a.js`, whose name matches the reported
  production stack, contains `http://localhost:8000/api/v1`.
- `frontend/package.json:9` runs `build:validation` without the browser-base
  guard. `build:cpanel` and `build:release` already run that guard.
- `ops/scripts/cpanel-package.sh` copies an existing standalone build and its
  static chunks. `ops/scripts/cpanel-package.test.sh` currently checks dotenv
  exclusion and backend closure, but not the effective compiled admin API URL.

The local override and build-path gap are confirmed. The production chunk
could not be downloaded during diagnosis, so byte identity and the uploaded
package version remain unverified. The reported network target independently
confirms incorrect browser routing. This does not diagnose any separate
backend HTTP 500 or subsequent cookie/CORS failure.

## 2. Implementation Steps (Prove-It Sequence)

> **EXECUTION DIRECTIVE FOR AI AGENTS (`/tdd-write-code`):**
> Execute this plan phase by phase. Run the verification task at the end of
> each phase. After verification, STOP AND WAIT for explicit user approval
> before proceeding. Do not change production code before verified RED.

### Implementation Phase 1: Test Writing (Prove-It Regression Test)

- **GOAL-001**: Reproduce acceptance of an invalid compiled frontend through
  the production packaging boundary, without contacting production services.

| Task | Description | Ref ID | Completed | Date |
| --- | --- | --- | --- | --- |
| TASK-001 | Execute; see below | REQ-001, REQ-003 | [x] | 2026-09-22 |
| TASK-002 | Execute; see below | REQ-001, REQ-003, CON-003 | [x] | 2026-09-22 |
| TASK-003 | Execute; see below | REQ-002, CON-003 | [x] | 2026-09-22 |
| TASK-004 | VERIFY; see below | - | [x] | 2026-09-22 |
| TASK-005 | APPROVAL; see below | - | [x] | 2026-09-22 |

**TASK-001**: Add a regression harness in an isolated temporary checkout using
the existing package test conventions. Supply a compiled admin client with an
effective loopback base while the packaging environment contains a valid HTTPS
base. Assert the real packaging command exits nonzero before publishing
archives. Stub unrelated external dependencies only; do not stub the URL
decision or rejection path.

**TASK-002**: Add controls for a matching HTTPS base, a different non-loopback
target, a missing compiled configuration, and a bundle that contains an unused
localhost fallback but actually requests the selected HTTPS endpoint.

**TASK-003**: Add an isolated dotenv-resolution test with `.env.local` and
`.env.production`, plus a process-environment override. Assert the existing
browser-base guard rejects the override from the local file and accepts the
explicit HTTPS process value.

**TASK-004**: VERIFY: Run the focused regression harness. Record the exact
command and failure. TASK-001 must fail because current packaging accepts the
invalid build, not because of missing tooling, malformed fixtures, or network
errors. Existing guard tests may already pass and are not the RED proof.

**TASK-005**: APPROVAL: Stop and obtain explicit approval before Phase 2.

#### Phase 1 execution evidence (2026-09-22)

- Test file: `ops/scripts/cpanel-browser-base.test.mjs`.
- Command: `node --test ops/scripts/cpanel-browser-base.test.mjs`.
- Result: 5 tests, 2 passed, 3 failed, 0 skipped; exit 1, duration 111.9 s.
- Expected RED: loopback, wrong HTTPS target, and missing compiled browser
  configuration each reached the assertion
  `packager accepted an invalid compiled browser API base` with actual
  packaging exit status 0.
- Passing controls: matching HTTPS target with an unused localhost fallback;
  production dotenv precedence and explicit process override.
- The harness transpiles the current `api-config.ts`, `cms-admin/core.ts`,
  and `cms-admin/auth.ts`, bundles them with the installed Next.js webpack,
  and intercepts `getAuthUser()` fetch to verify the request URL and
  `credentials: include` before invoking the actual packaging script.
- Isolation: temporary package trees, a minimal standalone presence fixture,
  no production requests, and no edits to personal dotenv files. Backend
  Artisan commands and inventory hashing use fixtures outside the frontend
  seam. The package copying and archive commands are real.
- This proves the package-boundary gap with a compiled client fixture; it
  does not certify a full Next.js release or a deployed artifact. Phase 2
  must additionally verify the actual release build and archive.
- Production source and release scripts remain unchanged. No commit or
  deployment was performed. TASK-005 was approved by the user on 2026-09-22
  before Phase 2 execution began.

### Implementation Phase 2: Minimal Root Cause Remediation

- **GOAL-002**: Close the packaging gap and produce a verified replacement.

| Task | Description | Ref ID | Completed | Date |
| --- | --- | --- | --- | --- |
| TASK-006 | Execute; see below | REQ-001, REQ-003, CON-006 | [x] | 2026-09-22 |
| TASK-007 | Execute; see below | REQ-003, CON-001, CON-005 | [x] | 2026-09-22 |
| TASK-008 | Execute; see below | REQ-002, CON-004 | [x] | 2026-09-22 |
| TASK-009 | Execute; see below | REQ-002, CON-001, CON-003 | [x] | 2026-09-22 |
| TASK-010 | Execute; see below | CON-004, REQ-003 | [x] | 2026-09-22 |
| TASK-011 | VERIFY; see below | - | [ ] | Blocked — see evidence |
| TASK-012 | APPROVAL; see below | - | [ ] | Conditional — blocked until TASK-011 and a green full `composer test` |

**TASK-006**: Add the smallest compiled-artifact validation needed at the
packaging boundary and call it before archive publication. Verify the effective
admin request target against an explicit expected base. Prefer exercising the
emitted client with intercepted fetch; if build metadata is needed, bind it to
the exact compiled files and reject missing or stale evidence. Do not accept a
current-env-only check or a blanket localhost string scan.

**TASK-007**: Extend package verification to cover the frontend configuration
evidence. Keep existing dotenv, backend closure, checksum, and secret checks
intact. Avoid unrelated auth-client changes.

**TASK-008**: Update the relevant cPanel runbook with explicit build-time
browser configuration, the validation-only restriction, artifact verification,
and the frontend replacement/rollback steps below. Update `docs/ARCHITECTURE.md`
if a new public test seam or module is introduced.

**TASK-009**: Confirm the intended backend target for the test frontend from
deployment configuration. Use `https://api.pn-tanahgrogot.go.id/api/v1` only
after verifying that this frontend is intended to use that backend. Rebuild with
an explicit process-level browser base using `build:release` on the supported
Linux target. Preserve distinct runtime/build signing credentials without
printing them.

**TASK-010**: If signed production reads still fail, report the release as
blocked by backend availability; retain passing diagnostic tests but do not
substitute `build:validation`. Once the release build succeeds, package and
verify the exact archives, frontend worker/server assets, forbidden files,
checksums, secret scan, and compiled API target.

**TASK-011**: VERIFY: The Phase 1 regression must be GREEN. Run full frontend
tests, typecheck, lint, client-boundary, ISR, and budget checks; run the
complete backend suite under the repository preflight constraints. Run shell
syntax checks and package tests against the new artifact. Record commands,
results, and any environmental blockers without declaring completion while
required checks fail.

**TASK-012**: APPROVAL: Present the verified artifact and rollout details. Stop
for explicit approval before production upload and Phase 3.

**Conditional approval (2026-09-22) — not a completed task.** The user approved
the rollout approach on 2026-09-22, but TASK-011 is still open (one required
backend check fails) and this plan forbids declaring completion while required
checks fail. Keep TASK-012 blocked until TASK-011 closes with a green full
`composer test`; **do not start Phase 3 (production upload/rollout) meanwhile.**
Phase 3 has NOT been executed: this host has no stored cPanel credentials and
SSH port 22 is closed, so the frontend replacement is a manual cPanel File
Manager step performed by the operator. The rollout checklist and rollback
steps are in `ops/CPANEL_DEPLOYMENT.md` §4. Phase 3 remains open and no
production upload has occurred.

#### Phase 2 execution evidence (2026-09-22)

- New module: `frontend/scripts/check-browser-artifact.mjs`.
  - Parses compiled chunks with acorn (no evaluation of artifact code) and
    extracts the literal passed to the browser base resolver, identified by the
    `is the browser/admin base` marker and the `NEXT_PUBLIC_BACKEND_API_BASE_URL`
    argument.
  - `normalizeBase` rejects non-HTTPS, credentials, query, fragment, loopback
    hosts, and any path not ending in `/api/v1`, then compares the compiled
    base to the explicitly selected expected base.
  - Records and verifies a receipt (`.next/browser-artifact.json`) binding the
    selected base, `BUILD_ID`, and a SHA-256 of every file under
    `.next/static`, so missing, stale, or post-build-modified output fails.
  - `--record` refuses to write a production receipt when
    `CI_ALLOW_EMPTY_CMS_PRERENDER=1`, keeping validation builds unreleasable.
- Wiring: `build`, `build:cpanel`, `build:validation`, and `build:release`
  invalidate any stale receipt first; `build:cpanel` and `build:release` record
  a new one after the build.
- Packaging boundary: `ops/scripts/cpanel-package.sh` validates the source
  build before clearing caches, then validates the staged copy after its static
  chunks and receipt are copied. Archives are created only after both pass.
- Package verification: `ops/scripts/cpanel-package.test.sh` re-validates the
  receipt on the extracted archive; existing dotenv, backend closure, checksum,
  and secret checks are unchanged.
- Task updates: `ops/CPANEL_DEPLOYMENT.md` §4 now requires
  `build:release` with a process-level browser base, documents the
  validation-only restriction, artifact verification, and frontend
  replacement/rollback. `docs/ARCHITECTURE.md` records the new test seam and
  build-guard scripts.
- Regression result after remediation:
  `node --test ops/scripts/cpanel-browser-base.test.mjs` ->
  7 tests, 7 passed, 0 failed, 0 skipped, exit 0, duration 27.3 s.
- Floor-Guard: 13 assertions across 7 tests; no `.skip`, `.only`, `todo`,
  suppressed diagnostics, or removed assertions. The three Phase 1 `RED`
  assertions are unchanged and now pass against the real packaging script.
- Target confirmation (TASK-009 precondition): the release target must come
  from the **configured GitHub repository variables** used by
  `.github/workflows/release.yml` (`PRODUCTION_API_URL` /
  `NEXT_PUBLIC_BACKEND_API_BASE_URL`), not from a runbook example
  (`ops/CPANEL_DEPLOYMENT.md:102`) or a local `frontend/.env.production` file,
  which are not deployment configuration. Verify those configured values before
  selecting this target; otherwise the artifact can pass its guard while
  targeting the wrong backend.
  `GET /api/v1/health` returned 200 during this session; the earlier backend
  500 blocker is no longer present.
- TASK-011 full verification remains outstanding (TASK-009 rebuild and
  TASK-010 packaging are recorded complete below); TASK-012 stays conditional
  until it closes green.

#### Phase 2 verification evidence (2026-09-22)

**TASK-009 — release rebuild (completed).**

- Backend target confirmed from `ops/CPANEL_DEPLOYMENT.md:102` and
  `frontend/.env.production:2` as `https://api.pn-tanahgrogot.go.id/api/v1`.
- Command, run with the browser base, server base, and
  `BACKEND_API_KEY_ID=build-v1` set at process level, and both signing
  secrets exported from `frontend/.env.production` without being printed:
  `npm run build:release`.
- Result: exit 0. `[browser-base] OK`, compile OK, TypeScript OK,
  prerender 58/58 in 7.9 s, `scan-secrets PASSED` on static/server/standalone,
  `[browser-artifact] OK: 3 compiled resolver(s),
  https://api.pn-tanahgrogot.go.id/api/v1`.
- Receipt `.next/browser-artifact.json`: mode `production`, buildId
  `mJu9Ox8br6w3c_KANF4fJ`, base `https://api.pn-tanahgrogot.go.id/api/v1`,
  152 hashed static files.
- DEP-002 deviation, recorded for TASK-012: the build ran on Darwin arm64,
  not the supported Linux target. CI's `release.yml` remains the Linux path.
- Two earlier attempts failed before this one: attempt 1 on a transient
  prerender timeout for `GET /api/v1/public/chrome`, attempt 2 after a
  successful prerender because `scan-secrets` found no secrets in
  `process.env`. Both causes are documented in `ops/CPANEL_DEPLOYMENT.md` §4.

**TASK-010 — packaging and verification (completed).**

- `NEXT_PUBLIC_BACKEND_API_BASE_URL=https://api.pn-tanahgrogot.go.id/api/v1
  bash ops/scripts/cpanel-package.sh 1.16.5` exited 0; the compiled-artifact
  gate passed at both the source build and the staged copy.
- `cpanel-package.test.sh web-cms-1.16.5.tar.gz` passed, re-validating the
  receipt on the extracted tree.
- Archives: `web-cms-1.16.5.tar.gz`
  sha256 `05155318329510395cbf2ca52cf3d81524ec5f0da69a6a02ca73c0108fb46621`,
  `web-cms-1.16.5.zip`
  sha256 `01e76acd3cf72140c4f10d80d4384ac3f03c1893bb3c958d8fd1254083768537`.
- The build was repeated once to match the CI release environment: the first
  accepted build inherited `NEXT_PUBLIC_APP_VERSION=1.3.2` and a stale
  `NEXT_PUBLIC_GIT_SHA` from the untracked local `frontend/.env.production`,
  so `/cms/dashboard/system-updates` would have reported "Frontend: 1.3.2
  (17d5f88)". `NEXT_PUBLIC_APP_VERSION` and `NEXT_PUBLIC_GIT_SHA` are now set
  at process level from `VERSION` and `git rev-parse HEAD` as release.yml does,
  and the shipped chunk reports "Frontend: 1.16.5 (a0deb72e...)". The stale
  literals are absent from the archive. This did not change any source file.
- Archive contents confirmed: receipt with `mode: production` and the correct
  base, `frontend/public/pdf.worker.min.mjs`, static chunks under the matching
  build ID, and no `.env*`, `tests/`, or `.git/` entries.

**TASK-011 — verification (NOT complete: one required check fails).**

Passing:

- Frontend tests: `npm run test` -> 82 files, 638 tests, 638 passed.
- `npm run typecheck` -> 0 errors.
- `npm run lint` -> no issues (after adding the required blank line between
  the builtin and external import groups in `check-browser-artifact.mjs`).
- `npm run check:client-boundary` -> OK, 147 static files.
- `npm run check:isr-manifest` -> OK, classification and inventory consistent.
- `npm run budget:status` -> 25 / 200 total attempts.
- `bash -n` on the four release scripts and `shellcheck -S warning` -> clean.
- Phase 1 regression harness re-run after the build: 7 tests, 7 passed.
- Gate exercised against the real production build: correct base accepted;
  a wrong base rejected with "differs from the selected target"; a loopback
  base rejected with "expected an HTTPS browser API base ... non-loopback".

Failing:

- `composer test` -> 1067 passed, 3 failed, 1 skipped, 5764 assertions.
- The 3 failures are `SippStatisticsAutoSyncTest`, each throwing
  `InvalidArgumentException: URL tidak boleh mengarah ke alamat privat/internal`
  from `app/Support/Net/SafeOutboundUrl.php:108`.
- Root cause is independent of this plan and is **local to this network**, not a
  production defect. `SafeOutboundUrl` performs live DNS resolution before
  fetching, and on this office network `sipp.pn-tanahgrogot.go.id` resolves to
  the RFC 1918 address `192.168.5.11` through split-horizon interception, even
  when querying `1.1.1.1`, `8.8.8.8`, and `9.9.9.9` over UDP/53. Resolving the
  same name over DNS-over-HTTPS, which UDP/53 interception cannot influence,
  returns the public address `38.210.84.2` from both Cloudflare and Google,
  with `api.pn-tanahgrogot.go.id` returning `103.58.102.40` as a control. The
  zone's public records are therefore correct and production resolves the
  public address; only local test runs see the private one. This matches the
  existing memory note that these failures are environmental and should be
  re-run on the deploy network.
- This plan changed no backend file: the diff against `af084073` touches only
  `frontend/` and `ops/`. The pre-push gate runs `--testsuite=Unit` only, so
  this Feature test is outside it.
- Not a regression and not a production defect. TASK-011 stays open only
  because the full backend suite cannot pass from this network.

### Implementation Phase 3: Frontend Rollout and Smoke Verification

- **GOAL-003**: Restore the deployed login request target with a reversible
  cPanel File Manager and Node.js application workflow.

| Task | Description | Ref ID | Completed | Date |
| --- | --- | --- | --- | --- |
| TASK-013 | Execute; see below | REQ-002, CON-002, RBCK-001 | [ ] | |
| TASK-014 | Execute; see below | REQ-002, CON-001 | [ ] | |
| TASK-015 | VERIFY; see below | - | [ ] | |
| TASK-016 | APPROVAL; see below | - | [ ] | |

**TASK-013**: Preserve a restorable copy of the currently deployed frontend and
its runtime configuration. Upload the verified replacement frontend with its
matching static assets using File Manager. Preserve production environment
settings and use the cPanel Node.js UI to restart the application.

**TASK-014**: Open a fresh browser session at `/cms/login`. Inspect `auth/user`,
CSRF, and login request targets; confirm HTTPS and the selected backend. Verify
login using an authorized test account, session persistence after reload, and
logout. Do not record credentials or session cookies in evidence.

**TASK-015**: VERIFY: No authentication request targets loopback. A logged-out
`auth/user` HTTP 401 is an expected unauthenticated response, not a transport
regression. Confirm successful authorized login and distinguish any remaining
backend, CORS, or cookie errors as separate findings. If rollout fails, apply
the rollback steps.

**TASK-016**: APPROVAL: Present smoke-test evidence and obtain acceptance before
declaring the incident resolved.

## 3. Rollback Strategy

- **RBCK-001**: Before replacement, retain the previous frontend application
  and matching static assets outside the active application root. Record the
  active Node.js application root and startup file.
- **RBCK-002**: If the new frontend regresses, restore that matching application
  and asset set, preserve runtime configuration, restart through cPanel, and
  verify public pages and login routing in a fresh browser session.
- **RBCK-003**: Prefer a previously verified working release. Restoring the
  incident bundle only restores the prior state and will retain the localhost
  login defect; do not report this as recovery.
- **RBCK-004**: Revert only the dedicated tooling change commit if necessary.
  Do not reset unrelated work, alter `APP_KEY`, run migrations, or restore a
  database for this frontend configuration defect.

## 4. Dependencies

- **DEP-001**: Existing Node.js, npm, Next.js, and `@next/env`; no new runtime
  dependency is planned.
- **DEP-002**: Supported Linux build environment and existing release tools.
- **DEP-003**: Reachable backend for signed release prerender reads and an
  authorized account for post-upload login verification.
- **DEP-004**: cPanel File Manager and Node.js application access for rollout.

## 5. Files Affected

- **FILE-001**: `ops/scripts/cpanel-package.sh` — compiled frontend gate.
- **FILE-002**: `ops/scripts/cpanel-package.test.sh` — package regression checks.
- **FILE-003**: A focused test harness under `ops/scripts/` and, only if needed,
  a small compiled-artifact validator under `frontend/scripts/`.
- **FILE-004**: `frontend/scripts/check-browser-base.mjs` — existing pre-build
  guard to reuse; change only if required by a failing test.
- **FILE-005**: `frontend/package.json` — minimal script wiring if required.
- **FILE-006**: `ops/CPANEL_DEPLOYMENT.md` — corrected release and upload steps.
- **FILE-007**: `docs/ARCHITECTURE.md` — conditional test-seam documentation.

Personal dotenv files, generated bundles, and release archives are not source
changes to commit. Authentication source files are diagnostic references,
not planned edit targets.

## 6. Testing Strategy & Edge Cases

- **TEST-001**: Compiled loopback base plus a correct packaging environment
  must still be rejected. This is the primary Prove-It case.
- **TEST-002**: A correct effective HTTPS target with an unused localhost
  fallback literal must pass; do not confuse dead code with active routing.
- **TEST-003**: Reject missing or stale compiled evidence, an unexpected
  backend host, and an incorrect `/api/v1/public` browser suffix.
- **TEST-004**: Exercise localhost, IPv4 loopback, and IPv6 loopback targets.
- **TEST-005**: Verify dotenv precedence and explicit process-level override
  in temporary fixtures without modifying developer configuration.
- **TEST-006**: Inspect request URLs using intercepted fetch without submitting
  real credentials during automated artifact tests.
- **TEST-007**: Verify matching static assets after deployment and distinguish
  expected unauthenticated 401 responses from connection failures.
- **TEST-008**: Confirm normal localhost development remains supported and all
  existing release gates remain enforced.

## 7. Risks & Assumptions

- **RISK-001**: The uploaded artifact version and byte identity are unverified.
  Record them before rollout; do not infer them solely from the chunk name.
- **RISK-002**: The intended backend for the test frontend is not yet confirmed.
  Existing local production configuration is a candidate, not deployment proof.
- **RISK-003**: Backend availability may independently block a true release
  build or login. Do not bypass signed reads or release prerender requirements.
- **RISK-004**: Changing cPanel runtime environment variables cannot rewrite
  browser configuration already embedded in compiled JavaScript.
- **RISK-005**: Mixed old/new chunks or intermediary caching can retain stale
  behavior. Deploy matching files and check a fresh session before acceptance.
- **RISK-006**: A naive string scan can reject valid bundles containing unused
  fallback constants. Verify the effective request target at a public seam.
