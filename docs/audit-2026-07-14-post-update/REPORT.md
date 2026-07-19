# Post-Update Codebase Audit — Synthesis

## Frozen audit contract

- Base commit: `98c9419b7973e32c2607eed11fc42dce10850228`
- Target commit: `de089743f69059aabebd31e9a928346dfd630c30`
- Diff mode: `--no-renames`
- Changed paths: **208** (verified by critic: `git diff --name-only --no-renames` reproduced independently)
- Ownership ledger: Security 29 · CI/release 27 · Updater 72 · Frontend 80 = 208, unowned 0 (critic-confirmed)
- Active-checkout exclusion: `docs/audit-2026-07-14-post-update/**`

> Tag note: `refs/tags/v1.3.1` resolved to `4127bc80…` during setup, not the authoritative base commit. The audit remains pinned to the immutable plan pair throughout.

> **Historical snapshot / current contract:** This audit is pinned to target commit `de089743f69059aabebd31e9a928346dfd630c30`, where the health response field was `server_time_unix`. After the audit, the live contract changed to `server_time`, formatted as ISO 8601 in `Asia/Makassar` with the `+08:00` offset. The historical `server_time_unix` wording in this report is retained as evidence of the pinned target.

## Executive status: NOT READY

Two conditions in the readiness policy are met:

1. **Confirmed Critical/High exists.** The fresh-context critic independently confirmed six High findings: CI01 (bootstrap hash crash, downgraded from Critical — fails safely with HTTP 500 before mutation), CI02 (checksum bypass), CI03 (`.env.example` build-block, downgraded from Critical — build fails cleanly, no defective artifact ships), CI04 (mutable action tags), CI05 (unvalidated version/commit provenance), and SEC02 (nonce throttle/invalidation rolled back by outer transaction).

2. **Release-blocking gates failed against the pinned repository.** Pint (1 style issue in `bootstrap-runner/bootstrap-v1.php`), PHPStan (323 errors; 2 in changed signing middleware — SEC03), the backend full suite (exit 255 — SEC01 test-helper 401 plus UNVERIFIED memory exhaustion), and Bun audit (35 advisories — CI08 reachability gap) all failed.

## Baseline command table

| Gate | Exit | Result | Attribution |
|---|---:|---|---|
| Composer validate | 0 | PASS | — |
| Composer audit | 0 | PASS | — |
| Pint | 1 | **FAIL** | CI01-adjacent; 1 style issue `bootstrap-runner/bootstrap-v1.php` |
| PHPStan | 1 | **FAIL** | SEC03 (2 `alreadyNarrowedType` at `ValidateApiSignature.php:101,155`); 321 others not proven delta-scoped |
| Backend suite (configured `composer test`) | 127 | **FAIL** | Pinned repository defect: `composer.json:54-56` resolves nonexistent `backend/ops/scripts/preflight.sh` |
| Backend suite (plan-authorized fallback) | 255 | **FAIL** | SEC01 test-helper 401 (`IntegrationSyncTest.php:109-111`); later 128 MiB exhaustion source UNVERIFIED |
| Bun audit | 1 | **FAIL** | 35 advisories (1 critical/7 high/20 moderate/7 low); CI08 — release gate does not run `composer audit` |
| ESLint | 0 | PASS | 25 warnings, 0 errors |
| TypeScript | 0 | PASS | `tsc --noEmit` |
| Vitest | 0 | PASS | 23 files, 188 tests |
| Validation build | 0 | PASS | Next.js 16.2.6, 61 static pages |
| Client-boundary guard | 0 | PASS | 88 files, no transport/HMAC/secret markers |
| ISR-manifest guard | 0 | PASS | Source classification consistent |
| Synthetic secret scan | 0 | PASS | Both 64-hex canaries absent from `.next/{static,server,standalone}` |
| Bootstrap runner syntax | 0 | PASS | — |
| Ops bootstrap syntax | 0 | PASS | — |
| cPanel package/deploy/preflight syntax | 0 | PASS | — |
| Repository preflight syntax | 0 | PASS | — |
| Backend preflight fallback | 0 | PASS | Root preflight completed; regenerated disposable caches |

Full per-gate commands, working directories, raw logs, and `results.tsv` in [`00-baseline.md`](./00-baseline.md).

## Critic dispositions

The fresh-context critic (`AuditCritic`, 18m33s) independently verified the 208-path ownership ledger and the 30-hook FaultInjection matrix, challenged every Critical/High finding against pinned source, and returned dispositions:

| Finding | Domain | Reported severity | Critic disposition | Final severity |
|---|---|---|---|---|
| CI01 | CI/release | Critical | **CONFIRMED (DOWNGRADE)** — `hash('sha256_file')` throws ValueError; catch returns 500 before mutation; no RCE/auth/secret/loss | **High** |
| CI02 | CI/release | Critical→High | **CONFIRMED** — empty-checksum bypass at `:225`; unreachable now (CI01 crashes first); exploitable after CI01 fix | **High** |
| CI03 | CI/release | Critical | **CONFIRMED (DOWNGRADE)** — `--exclude='!.env.example'` is invalid rsync negation; file absent; `unzip -l` exit 11 fails build cleanly under `set -euo pipefail` | **High** |
| CI04 | CI/release | High | **CONFIRMED** — `build-bootstrap.yml:35,58,197` use `@v4`/`@v2` tags; `release.yml` pins SHAs for the same actions | **High** |
| CI05 | CI/release | High | **CONFIRMED** — `build-bootstrap.yml:40-55` validates syntax only; no VERSION↔dispatch-input comparison | **High** |
| SEC02 | Security | High (NEEDS-EVIDENCE) | **CONFIRMED** — critic acted as second fresh reviewer; static proof chain complete through `FrontendOperationService:180,247,332` → `validateAndConsume` → `hitFailedSubmit`/`invalidateLive` on default connection → outer rollback | **High** |
| SEC01 | Security | Medium | **CONFIRMED** — runtime-verified 401 reproduction | **Medium** |
| UP05 | Updater | Medium | **CONFIRMED** — 30-hook count verified (`atomicRename :3475,3479` adds 2); 5 uncovered hooks confirmed | **Medium** |
| FE01 | Frontend | Medium | **CONFIRMED** — fail-open cache documented but delays maintenance detection | **Medium** |
| FE02 | Frontend | Medium | **CONFIRMED** — `isFinite` without `isInteger`; `page=1.5` passes | **Medium** |
| FE03 | Frontend | Medium | **CONFIRMED** — token in URL query param | **Medium** |
| FE04 / CI07 | Frontend+CI | Medium | **CONFIRMED (DUPLICATE)** — `createBudgetObserver()` never passed to transport `onAttempt`; consolidated to one finding | **Medium** |
| CI06 | CI/release | Medium | **CONFIRMED** — `@unlink` suppresses failure; unconditional 200 | **Medium** |
| CI08 | CI/release | Medium | **CONFIRMED** — release gate runs Pint+PHPUnit, not `composer audit` | **Medium** |
| CI09 | CI/release | Medium | **CONFIRMED** — template uses `test.` subdomain for production | **Medium** |
| SEC03 | Security | Low | **CONFIRMED** — redundant `is_string` after `empty()`; no runtime impact | **Low** |
| UP01 | Updater | Medium | **REJECT** — `RollbackManager.php` diff is `final class` + lock wrapper + visibility narrowing only; stale-file path unchanged | — |
| UP02 | Updater | Medium | **REJECT** — cPanel false-success path unchanged from base | — |
| UP03 | Updater | Medium | **REJECT** — VPS partial-symlink path unchanged from base | — |
| UP04 | Updater | Medium | **REJECT** — `SystemUpdateController.php` not in delta | — |

**Confirmed totals: 6 High · 9 Medium · 1 Low = 16 findings.** Rejected: 4 (UP01–UP04, pre-existing).

## Confirmed findings index (severity → domain)

### High

| ID | Title | Evidence | Report |
|---|---|---|---|
| CI01 | `hash('sha256_file')` crashes every bootstrap install | `backend/bootstrap-runner/bootstrap-v1.php:222-227`; reproduced `php -r` exit 255; catch `:415` returns 500 pre-mutation | [04](./04-ci-release-packaging.md) |
| CI02 | Empty-checksum bypass masked by CI01 | `backend/bootstrap-runner/bootstrap-v1.php:225` skips verification when checksum absent | [04](./04-ci-release-packaging.md) |
| CI03 | rsync excludes `.env.example`; build fails at verify step | `.github/workflows/build-bootstrap.yml:127-188`; `unzip -l` exit 11 fails `set -euo pipefail` at `:163` | [04](./04-ci-release-packaging.md) |
| CI04 | build-bootstrap uses mutable action tags | `.github/workflows/build-bootstrap.yml:35,58,197` (`@v4`/`@v2`); `release.yml:65,68,76` pins SHAs | [04](./04-ci-release-packaging.md) |
| CI05 | Unvalidated source_version/commit pairing | `.github/workflows/build-bootstrap.yml:40-55` validates syntax only | [04](./04-ci-release-packaging.md) |
| SEC02 | Nonce throttle/invalidation rolled back by outer transaction | `FrontendOperationService.php:180,247,332` (`DB::transaction`); `NonceAuthority.php:173-209,628-633,800-818` | [02](./02-signing-and-nonce-security.md) |

### Medium

| ID | Title | Evidence | Report |
|---|---|---|---|
| CI06 | Runner self-deletion suppressed; false 200 | `backend/bootstrap-runner/bootstrap-v1.php:321-341` (`@unlink` + unconditional 200) | [04](./04-ci-release-packaging.md) |
| CI08 | Release gate omits `composer audit` | `.github/workflows/release.yml:83-95` | [04](./04-ci-release-packaging.md) |
| CI09 | Template uses test domain for production frontend | `ops/cpanel.env.template:12` (`test.pn-tanahgrogot.go.id`) vs `ENVIRONMENT.md:7` | [04](./04-ci-release-packaging.md) |
| SEC01 | Test helper `time()` vs verifier `Date::now()` clock mismatch | `backend/tests/Concerns/SignsApiRequests.php:10-13`; `ValidateApiSignature.php:107`; focused 401 reproduction | [02](./02-signing-and-nonce-security.md) |
| UP05 | 5 of 30 FaultInjection hooks lack test arming | `FrontendOperationService.php:358,2476,2485,3475,3479`; `BootstrapService.php:305,701` | [01](./01-updater-control-plane.md) |
| FE01 | Maintenance cache fail-open on network error | `frontend/src/proxy.ts:42-88` (caches `false` for 30s on network error) | [03](./03-frontend-boundaries.md) |
| FE02 | Route handlers accept fractional page values | `frontend/src/app/api/public/jadwal-sidang/route.ts:19-32` (`isFinite` without `isInteger`) | [03](./03-frontend-boundaries.md) |
| FE03 | Status credential in URL query param | `frontend/src/app/(public)/status/page.tsx:57-66` | [03](./03-frontend-boundaries.md) |
| FE04/CI07 | Budget observer unwired to signed transport | `frontend/scripts/build-ledger.mjs:154-172` (`createBudgetObserver()` never passed to `onAttempt`) | [03](./03-frontend-boundaries.md) / [04](./04-ci-release-packaging.md) |

### Low

| ID | Title | Evidence | Report |
|---|---|---|---|
| SEC03 | PHPStan redundant `is_string` guards | `ValidateApiSignature.php:99-103,155` (`alreadyNarrowedType` after `empty()` at `:95`) | [02](./02-signing-and-nonce-security.md) |

## Verified-clean invariants

These contracts were verified against pinned source. Where the only evidence is a static test anchor (backend suite failed before runtime execution), the limitation is stated.

| Invariant | Domain | Contract | Evidence | Coverage limit |
|---|---|---|---|---|
| Lock order preserved on all mutation paths | Updater | External flock → V2 cache lock → legacy mutation lock → row lock; no path reverses | `LockBoundaryTest.php` (static anchor) | Backend suite failed; runtime proof not independently confirmed |
| Phase-A identity persisted before external writes | Updater | Directory identity created with no-clobber before any write; journal records each rename boundary | `JournalIdentityTest.php`, `AdversarialIdentityTest.php` (static anchors) | Same |
| Deterministic convergence after post-first-rename fault | Updater | Compensation restores previous consistent state after any fault | `CombinedOrchestrationContractTest.php`, `RollbackFaultMatrixTest.php:54-60` (static anchors) | Same |
| Control-root/symlink identity revalidated before mutation | Updater | Revalidated before every mutation step | `ControlRootTest.php` (static anchor) | Same |
| HMAC signing contract correct | Security | Fail-closed on missing/malformed secrets; build-v1 GET-only; constant-time comparison; no error leakage; single clock authority | `ValidateApiSignatureBuildV1Test.php`, `ApiCredentialsTest.php`, `CanonicalQueryTest.php`, `SignatureFixtureTest.php` — **runtime-verified**: `php artisan test tests/Unit/Support/ApiSignature` → 7 tests, 35 assertions passed | Critic corrected: report 02 over-stated "all static" at `:144`; runtime evidence cited at `:142` |
| No secret enters browser bundles | Frontend+Security | HMAC secrets and server-only transport absent from `.next` output | `check:client-boundary` (88 files clean), `scan:secrets` (both canaries absent), `server-client-boundary.test.ts` (4 passed) | Runtime-verified via build + post-build guards |
| CORS single-origin constraint | Security | Only `FRONTEND_URL` origin; signing headers allowlisted | `cors.php:6-24` | Actual env value not visible in worktree |
| CutoverNonceProvenance CSRF binding | Security | Per-boot HMAC key non-configurable; domain validates signature not just presence | `CutoverNonceProvenance.php:36,67-84` | Static inspection only |
| Health endpoint discloses no credentials | Security | Exposes only `server_time_unix`, `app_version`, `environment` | `HealthController.php:13-30` | Static anchor |
| CMS session-cookie gate consistent, no redirect loop | Frontend | Cookie name read consistently; missing cookie falls through to public frontend | `proxy.ts:16-17` reads `process.env.SESSION_COOKIE` (fallback `web-cms-session`); `proxy.test.ts` (14 tests) | **Critic correction**: report 03:41 cited wrong file (`api-config.ts`) and wrong name (`cms_session`); contract valid but evidence chain corrected |
| Health URL / proxy routes not SSRF/open-redirect | Frontend | Target origin from fixed env var; no user-supplied URL component | `proxy.ts:23-42`, `next.config.ts:1-116` | Static |
| Canonicalization parity (PHP ↔ TS) | Security+Frontend | Identical canonical string + HMAC for 14 vector cases; both reject malformed percent sequences | Shared `canonical-query.json` fixture; both suites pass | Surrogate-range gap (PHP throws, TS substitutes U+FFFD); no production build-v1 request proven to carry surrogates |

## Coverage gaps and unverified checks

| Item | Status | Detail |
|---|---|---|
| Backend full suite | **FAILED / partially explained** | SEC01 explains the focused 401. The 128 MiB memory exhaustion during V2 artifact construction has an UNVERIFIED override source — the `-d memory_limit=1G` request may not have applied. Full pass/fail counts unavailable because fatal termination prevented the summary. |
| PHPStan 323 errors | **2 confirmed delta-scoped (SEC03)** | 321 others not proven to originate from the delta; they pre-date it or are in unchanged files. The gate blocks regardless. |
| Bun audit 35 advisories | **Reachability open** | 1 critical, 7 high, 20 moderate, 7 low. CI08 shows the release gate does not run `composer audit` for backend; frontend advisories' runtime/development reachability is not separately proven. |
| Nonce failed-submit persistence (production database cache) | **Static proof only (SEC02)** | Existing test switches to array cache (`CutoverHttpTest.php:624-655`); `phpunit.xml` sets `CACHE_STORE=array` globally. No HTTP + database-cache regression test. |
| Canonical-query surrogate range | **Gap, severity unproven** | PHP `mb_check_encoding` rejects `%ED%A0%80`–`%ED%BF%BF`; V8 `decodeURIComponent` substitutes U+FFFD. No shared fixture exercises surrogates; no production request proven to carry them. |
| Code-review graph | **Incomplete** | `get_minimal_context` returned 0 nodes/0 edges; `detect_changes` enumerated 208 paths but returned 0 changed functions. Retained as advisory only. |
| `recall.py` lessons | **BLOCKED** | `<AUDIT_ROOT>/.agent/tools/recall.py` absent from pinned worktree. All four reviewers recorded BLOCKED/UNVERIFIED for the lessons-consultation contract. |

## Omissions and report corrections (critic-flagged)

1. **Frontend cookie evidence** — `03-frontend-boundaries.md:41` claims proxy reads `SESSION_COOKIE` from `api-config.ts` (`cms_session`). Actual: `proxy.ts:16-17` reads `process.env.SESSION_COOKIE` with `web-cms-session` fallback. `cms_session` appears nowhere; `api-config.ts` has zero cookie references. The routing contract is valid; the evidence chain cites the wrong file and wrong name.
2. **Security coverage over-statement** — `02-signing-and-nonce-security.md:144` says "All evidence is static anchor inspection" but `:142` cites runtime evidence (`php artisan test tests/Unit/Support/ApiSignature` — 7 tests passed). Over-conservative error, not over-optimistic.

## Cross-domain seam analysis (critic-verified)

| Seam | Trace | Result |
|---|---|---|
| Release artifact → validator → installer | CI01 hash crash at `bootstrap-v1.php:222` occurs before CI02 checksum-bypass at `:225`; both in the same verify block. CI03 `.env.example` exclusion fails the packaging step upstream. The artifact never reaches the installer because the build fails cleanly. | **CI01+CI02+CI03 fix together** — fixing CI01 alone activates CI02's bypass path |
| Frontend signer → backend verifier | SEC01 clock mismatch is test-only (production uses real clock). The production signing contract, canonicalization parity, and credential validation are verified clean. Surrogate-range divergence is an unproven gap. | **No production signing defect confirmed** |
| Cutover HTTP → nonce → facade | SEC02 confirmed: `POST /admin/cutover/activate` → `CutoverNonceController` → `FrontendOperationService::activateWithNonce` (`:180` `DB::transaction`) → `validateAndConsume` → `hitFailedSubmit`/`invalidateLive` write on default connection → outer rollback undoes them. | **Confirmed production defect** |
| Proxy/ISR → server transport | FE01–FE04 are frontend-local; none conflicts with or duplicates Security-owned candidates. FE04/CI07 is a cross-domain duplicate (budget observer owned by both frontend script and release workflow). | **Consolidated** |

## Prioritized remediation order

Each fix is a separate implementation plan. Listed by severity and dependency.

1. **CI01 + CI02 (fix together)** — Replace `hash('sha256_file', $path)` with `hash_file('sha256', $path)` at `bootstrap-v1.php:222`. In the same change, require a non-empty checksum at `:225` (reject empty/absent rather than skipping verification). Regression: bootstrap install with a valid checksum succeeds; with an empty/altered checksum returns 500; with no checksum returns 500.
2. **CI03** — Replace the invalid `--exclude='!.env.example'` rsync negation in `build-bootstrap.yml` with a correct include-after-exclude pattern (or `rsync --include='.env.example' --exclude='*'` scoped to the target). Regression: `.env.example` present in the staging archive; `unzip -l` finds it; the verify step passes.
3. **SEC02** — Move `hitFailedSubmit()` and `invalidateLive()` persistence outside the outer claim `DB::transaction` (dedicated connection or post-commit dispatch). Regression: HTTP + database-cache test with `CACHE_STORE=database` where five wrong phrases persist the counter, the sixth returns 422, and a session-mismatch submission leaves the challenge persisted as `invalidated`.
4. **CI04 + CI05** — Pin `actions/checkout`, `actions/upload-artifact`, and `actions/download-artifact` to full SHAs in `build-bootstrap.yml` (matching `release.yml`). Add a VERSION↔dispatch-input assertion at `build-bootstrap.yml:40-55`. Regression: workflow `git diff` shows no `@v` tags; dispatch with mismatched VERSION exits non-zero.
5. **SEC01** — Change `SignsApiRequests::signedGetJson`/`signedPostJson` from `time()` to `Date::now()->getTimestamp()`. Regression: `IntegrationSyncTest` with `travelTo` returns 200.
6. **CI06** — Replace `@unlink` with error-checked deletion; return 500 on failure at `bootstrap-v1.php:321-341`. Regression: forced deletion failure returns non-200.
7. **FE04/CI07** — Pass `createBudgetObserver()` to the transport's `onAttempt` option. Regression: build-ledger script produces a non-empty observation record after a signed request.
8. **FE01** — Cache network errors as indeterminate (not healthy) or shorten the fail-open TTL. Regression: maintenance endpoint down → proxy does not serve cached-healthy for the full 30s window.
9. **FE02** — Add `Number.isInteger` check for `page`; bound `keyword` length. Regression: `page=1.5` returns 400; `keyword` exceeding limit returns 400.
10. **FE03** — Move `STATUS_PAGE_TOKEN` from URL query to `X-Status-Token` header. Regression: token absent from server access logs and browser history.
11. **CI08** — Add `composer audit --no-interaction` to `release.yml:83-95`. Regression: workflow runs composer audit; advisory exits non-zero.
12. **CI09** — Replace `test.pn-tanahgrogot.go.id` with `pn-tanahgrogot.go.id` in `cpanel.env.template:12`. Regression: template origin matches `ENVIRONMENT.md`.
13. **UP05** — Arm the 5 uncovered FaultInjection hooks (`BootstrapService:305,701`; `FrontendOperationService:358,2476,2485`) with test assertions. Regression: each hook has a named test that asserts the fault path executes.
14. **SEC03** — Remove redundant `is_string` guards or configure `treatPhpDocTypesAsCertain: false`. Regression: focused PHPStan on `ValidateApiSignature.php` reports 0 errors.

## Methodology and scope

- **Isolation**: all behavioral source reads, test/build runs, and dependency copies operated in a disposable detached worktree at `de089743`. Active checkout writes limited to `docs/audit-2026-07-14-post-update/**`. Cleanup supervisor (`post-update-audit-cleanup`) trap-validated before removal.
- **Evidence contract**: every confirmed finding cites `path:line` and a reproduction command or static proof chain. Verified-clean invariants cite named tests/tool output. Claims without `path:line` are labeled `UNVERIFIED` and excluded from conclusions.
- **Critic independence**: the critic did not perform any domain audit. It independently reproduced the ownership ledger (208 paths), the 30-hook FaultInjection matrix, and the SEC02 static proof as a second fresh reviewer.
- **Rejected findings**: UP01–UP04 (pre-existing legacy rollback defects; `RollbackManager.php` diff is structural-only and `SystemUpdateController.php` is absent from the delta) do not appear in the confirmed index.
- **Scope boundary**: SIPP synchronization and WordPress import internals are excluded (implementation files absent from the delta). The surrogate-range canonical-query gap is recorded but its production impact is unproven.
