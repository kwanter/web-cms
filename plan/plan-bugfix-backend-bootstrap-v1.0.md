---
goal: Restore Laravel Backend Bootstrap After cPanel v1.16.4 Update
version: 1.0
date_created: 2026-09-22
last_updated: 2026-09-22
status: "Planned"
tags: ["bug-fix", "remediation", "patch", "tdd", "release"]
---

# Introduction

![Status: Planned](https://img.shields.io/badge/status-Planned-yellow)

The cPanel `v1.16.4` update leaves the Laravel backend returning HTTP 500 before
route dispatch. The supplied health URL also uses the segments in the wrong
order: the route is `/api/v1/health`, not `/v1/api/health`.

The error log proves two deployment-boundary failures. First, Composer's
autoload metadata still requires `vendor/phpstan/phpstan/bootstrap.php`, while
the package builder removes that directory through the unanchored
`--exclude='phpstan*'` rule. Second, the deployed backend has no usable
`APP_KEY`, so Laravel cannot construct its encrypted session manager. A missing
or invalid vendor tree prevents the deploy bootstrap from repairing the
environment configuration.

## 1. Requirements & Constraints (Fix Constraints)

- **REQ-001**: A release artifact must contain every file referenced by its
  production Composer autoload metadata; no dev-only autoload reference may
  point to an omitted file.
- **REQ-002**: The deployed backend must bootstrap with the existing production
  `.env` and `APP_KEY` before serving `/api/v1/health`.
- **REQ-003**: Health smoke checks and documentation must use the canonical
  `/api/v1/health` route.
- **REQ-004**: Existing production encryption material must be preserved;
  generating a new `APP_KEY` is allowed only for a first install with no prior
  encrypted data.
- **CON-001**: The public API response shape and health controller behavior must
  remain unchanged.
- **CON-002**: The fix must not commit `.env`, API secrets, database passwords,
  or generated production keys.
- **CON-003**: The cPanel package must remain compatible with both prebuilt
  vendor uploads and Composer-installed production dependencies.
- **CON-004**: Package validation must fail closed before an artifact is pushed
  or published when Composer autoload references are missing.
- **CON-005**: Rollback must restore the last known-good backend/vendor tree and
  preserve the existing production `.env`.

## 2. Implementation Steps (Prove-It Sequence)

> **⚠️ EXECUTION DIRECTIVE FOR AI AGENTS (`/tdd-write-code`):**
> Execute this plan phase by phase. Run the specific verification task at the
> end of each phase. After a phase is tested, stop and wait for the user's
> explicit approval before proceeding to the next phase.

### Implementation Phase 1: Test Writing (Prove-It Regression Tests)

- **GOAL-001:** Reproduce the malformed release artifact and bootstrap failure
  before changing the package or deploy implementation.

| Task | Description | Ref ID | Completed | Date |
| --- | --- | --- | :---: | --- |
| TASK-001 | Add an executable package validation test under `ops/scripts/` that builds or inspects a cPanel artifact, extracts Composer autoload file references, and asserts every referenced file exists in the archive. The current `phpstan/phpstan/bootstrap.php` omission **MUST FAIL (RED)**. | REQ-001, CON-004 | [ ] | |
| TASK-002 | Add a backend bootstrap smoke test that creates a temporary production-like `.env` with an explicit `APP_KEY`, loads `vendor/autoload.php`, boots Laravel, and requests `/api/v1/health`; assert that the response is not a framework bootstrap fatal. | REQ-002, REQ-003 | [ ] | |
| TASK-003 | Add a deployment configuration test documenting the two safe paths: preserve an existing `APP_KEY`, or generate one only when the target is a first install. Assert that the package itself contains no `.env` or secret-bearing dotenv file. | REQ-004, CON-002 | [ ] | |
| TASK-004 | Capture the supplied log signatures as inert fixtures/assertions: missing `phpstan/phpstan/bootstrap.php` and `MissingAppKeyException`. | REQ-001, REQ-002 | [ ] | |
| TASK-005 | **VERIFY:** Run the focused package/bootstrap tests. They **MUST FAIL (RED)** against the current package builder or reproduce the reported bootstrap failure for the expected reason. | - | [ ] | |
| TASK-006 | **APPROVAL:** 🛑 Wait for explicit user confirmation before Phase 2. | - | [ ] | |

### Implementation Phase 2: Minimal Root Cause Remediation

- **GOAL-002:** Produce a self-consistent production vendor tree and make the
  deploy bootstrap validate environment prerequisites before serving traffic.

| Task | Description | Ref ID | Completed | Date |
| --- | --- | --- | :---: | --- |
| TASK-007 | Correct the cPanel package vendor strategy in `ops/scripts/cpanel-package.sh`: anchor root-level config exclusions so `vendor/phpstan` is not accidentally removed from a dev-generated autoload tree, or build a clean `composer install --no-dev --optimize-autoloader` vendor tree in the package staging directory. | REQ-001, CON-003 | [ ] | |
| TASK-008 | Add package validation that runs after archive creation and before release publication: verify Composer autoload closure, required framework files, forbidden-file guard, and checksum. | REQ-001, CON-004 | [ ] | |
| TASK-009 | Harden the deployment/bootstrap sequence so `.env` existence and non-empty `APP_KEY` are checked before Laravel commands run; emit a clear operator error when the environment is missing instead of serving repeated HTTP 500 responses. | REQ-002, REQ-004 | [ ] | |
| TASK-010 | Preserve the current `APP_KEY` during updates; limit `key:generate --force` to an explicitly identified first-install path and document the recovery command for an existing deployment. | REQ-004, CON-005 | [ ] | |
| TASK-011 | Update health smoke commands and operational documentation to call `/api/v1/health`; retain `/v1/api/health` as an explicitly invalid legacy URL if it must be documented. | REQ-003, CON-001 | [ ] | |
| TASK-012 | **VERIFY:** Re-run the Phase 1 tests. They **MUST PASS (GREEN)** against the corrected package and bootstrap sequence. | - | [ ] | |
| TASK-013 | **VERIFY:** Build a new release artifact, extract it in a clean temporary directory, verify autoload closure/checksum/forbidden files, and run the health endpoint smoke. | CON-003, CON-004 | [ ] | |
| TASK-014 | **APPROVAL:** 🛑 Wait for explicit user confirmation before pushing a corrected tag or deploying the artifact. | - | [ ] | |

## 3. Rollback Strategy

- **RBCK-001**: Stop serving the new backend and restore the previous known-good
  cPanel backend/vendor tree.
- **RBCK-002**: Restore the existing production `.env` and `APP_KEY` from the
  protected deployment copy; never replace it with a newly generated key during
  rollback.
- **RBCK-003**: Restore the previous release tag/package and verify
  `/api/v1/health` before reopening traffic.
- **RBCK-004**: Preserve the failing artifact and its logs for postmortem; do
  not delete them until the package validation regression is recorded.

## 4. Dependencies

- **DEP-001**: Composer 2 and PHP 8.3 for production vendor generation or
  autoload validation.
- **DEP-002**: The existing cPanel `.env` with `APP_KEY`, database credentials,
  and API secrets must be present on the target host.
- **DEP-003**: The existing release signer and forbidden-file guard remain part
  of publication validation.

## 5. Files Affected

- **FILE-001**: `ops/scripts/cpanel-package.sh` — correct vendor exclusion or
  production vendor build and add autoload-closure validation.
- **FILE-002**: `ops/scripts/cpanel-deploy.sh` — fail clearly on missing `.env`/
  `APP_KEY` and preserve existing encryption material.
- **FILE-003**: `ops/scripts/cpanel-package.test.sh` (new) — package integrity
  and forbidden dotenv/autoload regression tests.
- **FILE-004**: `backend/tests/Feature/HealthEndpointTest.php` (new or existing
  health seam) — bootstrap and canonical route smoke coverage.
- **FILE-005**: `ops/DEPLOYMENT.md` and `ops/CPANEL_DEPLOYMENT.md` — canonical
  health URL, APP_KEY preservation, and vendor recovery instructions.

## 6. Testing Strategy & Edge Cases

- **TEST-001**: Assert that every Composer `autoload.files` entry exists inside
  the packaged vendor tree.
- **TEST-002**: Assert that production packages contain no `.env`,
  `.env.production`, or secret-bearing dotenv files.
- **TEST-003**: Test first-install APP_KEY generation separately from update
  behavior that must preserve an existing key.
- **TEST-004**: Test `/api/v1/health` with a valid app key and confirm the
  reversed `/v1/api/health` path is not treated as the canonical endpoint.
- **TEST-005**: Run the package smoke against both the prebuilt-vendor path and
  a clean Composer `--no-dev` vendor path where the hosting environment allows.

## 7. Risks & Assumptions

- **RISK-001**: Replacing a production `APP_KEY` invalidates encrypted cookies,
  sessions, and any encrypted application data; recovery must preserve the old
  key.
- **RISK-002**: Running Composer on shared hosting may be unavailable or lack
  required PHP extensions; the package must remain capable of carrying a clean
  prebuilt production vendor tree.
- **RISK-003**: Existing deployments may contain a partially extracted vendor
  directory; package deployment must use an atomic directory replacement or a
  validated vendor copy before traffic resumes.
- **ASSUMPTION-001**: The 500 response is caused by application bootstrap
  failures shown in the supplied `error_log`, not by the health controller's
  business logic.
