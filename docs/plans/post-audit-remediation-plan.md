# Post-Audit Remediation Plan

## Context
Fix all 16 confirmed findings from `docs/audit-2026-07-14-post-update/REPORT.md`. All changes are in the active checkout (no worktree needed). Each finding has a regression-test contract.

## Slices (6 parallel, file-disjoint)

### Slice 1 — Bootstrap Runner (CI01+CI02+CI06)
**File:** `backend/bootstrap-runner/bootstrap-v1.php`

- **CI01** `:222` — Replace `hash('sha256_file', $path)` with `hash_file('sha256', $path)`. `'sha256_file'` is not a valid hash algo; PHP throws ValueError.
- **CI02** `:225` — Require non-empty checksum. Currently `$expectedChecksum !== ''` allows empty/absent to skip verification. Change to: throw RuntimeException when checksum is empty/absent.
- **CI06** `:321-341` — Replace 3× `@unlink()` with error-checked `unlink()` that throws on failure. Return 500 if self-deletion fails instead of unconditional 200.

**Regression:** `php -l bootstrap-v1.php` (syntax); manual: empty checksum → RuntimeException; valid checksum → proceeds.

### Slice 2 — Build Workflow (CI03+CI04+CI05)
**File:** `.github/workflows/build-bootstrap.yml`

- **CI03** `:127-188` — Replace invalid `--exclude='!.env.example'` rsync negation with correct include-after-exclude: `rsync --include='.env.example' --exclude='*'` or remove the exclude for `.env.example` so it's included in staging.
- **CI04** `:35,58,197` — Pin `actions/checkout`, `actions/upload-artifact`, `actions/download-artifact` to full commit SHAs matching `release.yml:65,68,76`.
- **CI05** `:40-55` — Add assertion comparing `VERSION` file content against the `source_version` dispatch input. Exit non-zero on mismatch.

**Regression:** `yamllint` or `actionlint` (if available); manual diff review.

### Slice 3 — Release/Ops Config (CI08+CI09)
**Files:** `.github/workflows/release.yml`, `ops/cpanel.env.template`

- **CI08** `release.yml:83-95` — Add `composer audit --no-interaction` step to the release validation job, after Pint/PHPUnit.
- **CI09** `cpanel.env.template:12` — Change `test.pn-tanahgrogot.go.id` to `pn-tanahgrogot.go.id` (remove `test.` prefix).

**Regression:** Manual review; grep for `test.pn-tanahgrogot` (should be 0 hits in template).

### Slice 4 — Backend Security (SEC01+SEC02+SEC03)
**Files:** `backend/tests/Concerns/SignsApiRequests.php`, `backend/app/Http/Middleware/ValidateApiSignature.php`, `backend/app/Services/Updater/V2/NonceAuthority.php`, `backend/app/Services/Updater/V2/FrontendOperationService.php`, `backend/app/Services/Updater/V2/ControlPlaneException.php`

- **SEC01** `SignsApiRequests.php:12,30` — Change `time()` to `Date::now()->getTimestamp()` in both `signedGetJson` and `signedPostJson`. Add `use Illuminate\Support\Facades\Date;` import.
- **SEC02** — Root cause: `hitFailedSubmit()` and `invalidateLive()` writes roll back with the outer `DB::transaction()`. Fix: add a `rejectionContext` to `ControlPlaneException`; in `validateAndConsume`, attach the rejection payload (rateKey, update, action, reason, operator) before throwing; in the 3 facade methods (`activateWithNonce:180`, `cutoverWithNonce:247`, `rollbackWithNonce:332`), catch `ControlPlaneException` after the transaction rolls back, apply the rejection accounting via `nonceAuthority()->applyRejection()`, then re-throw.
- **SEC03** `ValidateApiSignature.php:101,155` — Remove the redundant `! is_string($timestampHeader)` and `! is_string($signatureHeader)` checks. `$request->header()` returns `string|null` and `empty()` at `:95` already eliminated null. Replace with direct preg_match/hash_equals on the value.

**Regression:** `php artisan test tests/Unit/Support/ApiSignature` (should pass with SEC01 fix); focused `php artisan test --filter=ValidateApiSignature` (SEC03); focused nonce test for SEC02.

### Slice 5 — Backend Test Coverage (UP05)
**Files:** `backend/tests/Feature/Updater/V2/ActivationFaultMatrixTest.php`, `RollbackFaultMatrixTest.php`, `BootstrapServiceStagingTest.php`

- Arm 5 uncovered FaultInjection hooks with test entries:
  - `BootstrapService.php:305` → add `FaultInjection::arm(...)` entry in `BootstrapServiceStagingTest`
  - `BootstrapService.php:701` → same
  - `FrontendOperationService.php:358` (`after_claim_before_fs:rollback`) → add entry in `RollbackFaultMatrixTest`
  - `FrontendOperationService.php:2476` (`before_final_row:completed`) → add data-provider entry in `ActivationFaultMatrixTest`
  - `FrontendOperationService.php:2485` (`after_final_row:completed`) → add data-provider entry in `ActivationFaultMatrixTest`

**Regression:** `php artisan test --filter=FaultMatrix` or `--filter=BootstrapService` (should pass with new entries).

### Slice 6 — Frontend (FE01+FE02+FE03+FE04)
**Files:** `frontend/src/proxy.ts`, `frontend/src/app/api/public/jadwal-sidang/route.ts`, `frontend/src/app/(public)/status/page.tsx`, `frontend/scripts/build-ledger.mjs` (+ transport wiring location)

- **FE01** `proxy.ts:85-88` — On network error catch, do NOT cache `isMaintenance: false` for the full TTL. Either skip caching (let the next request retry immediately) or use a shorter error TTL (e.g., 5s instead of 30s).
- **FE02** `route.ts:27,30` — Change `Number.isFinite(page)` to `Number.isInteger(page)` (and same for `per_page`). Add keyword length bound: `keyword.length > 200` → 400.
- **FE03** `status/page.tsx:64` — Move `token` from URL query param to `X-Status-Token` header in the fetch call.
- **FE04** `build-ledger.mjs:154-172` — Wire `createBudgetObserver()` into the CMS transport's `onAttempt` option. Find where `signedCmsRequestWithRetry` or equivalent is called during build (likely `next.config.ts` or a build script) and pass the observer.

**Regression:** `bun run test` (Vitest — should pass with FE02 fix); `bun run lint` + `bun run typecheck`; `bun run build` (FE04 wiring).

## Verification (after all slices)
1. `cd backend && composer test` (or fallback: preflight + `php artisan test`)
2. `cd frontend && bun run lint && bun run typecheck && bun run test && bun run build`
3. `php -l backend/bootstrap-runner/bootstrap-v1.php`
4. `bash -n ops/scripts/cpanel-package.sh`
5. `./vendor/bin/pint --test backend/bootstrap-runner/bootstrap-v1.php`
6. `./vendor/bin/phpstan analyse --memory-limit=1G app/Http/Middleware/ValidateApiSignature.php` (SEC03 — 0 errors)
