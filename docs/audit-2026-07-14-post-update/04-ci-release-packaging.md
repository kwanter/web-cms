# CI, Release, and Packaging Audit

**Consulted lessons before acting:** `<AUDIT_ROOT>/.agent/tools/recall.py ...` exited 127 — recorded BLOCKED/UNVERIFIED.

## Overall correctness: Incorrect

CI/release domain contains two critical runtime defects in the new bootstrap runner (invalid hash algorithm crashes every install; checksum bypass allows unverified mutation) and one critical build defect in the new bootstrap workflow (.env.example excluded then required). Two additional HIGH findings: bootstrap workflow uses mutable action tags, and the bootstrap dispatch accepts unvalidated source_version/commit pairs. The release build budget is not wired to transport calls (MEDIUM gap). The runner self-deletion suppression (MEDIUM), composer audit omission in release gate (MEDIUM), and production template vs docs origin drift (MEDIUM) round out the actionable delta. Package tar symlink/hardlink behavior and extracted-member verification remain UNVERIFIED. The official package manifest lacks protocol-2 fields, so every release follows legacy install path — intentional per updater boundary. Baseline failures attributed: composer test inherit, Pint on new runner, Bun audit pre-existing with runtime dompurify/tiptap chain. Release-blocking gates that passed: composer validate/audit, all syntax checks, validation build, secret scan, client-boundary, ISR manifest.

### CI01 — Call `hash_file` so bootstrap installs can reach checksum verification
- Severity: Critical
- Confidence: Verified
- Contract at risk: Every bootstrap install must verify the uploaded package against a detached checksum before staging/replacing the backend.
- Evidence: `backend/bootstrap-runner/bootstrap-v1.php:219-225`
- Reproduction or verification: `php -r 'hash("sha256_file", __FILE__);'` exited 255 with "Argument #1 ($algo) must be a valid hashing algorithm". The existing suite tests Laravel bootstrap primitives, not this standalone runner path.
- Existing coverage: None found for standalone bootstrap-v1.php execution.
- Coverage gap: No unit or integration test calls the standalone bootstrap runner directly with a real TAR.GZ and checksum. The existing BootstrapRunnerTest tests the Laravel bootstrap primitives rather than executing this standalone runner path.
- Recommendation: Replace `hash("sha256_file", ...)` with `hash_file("sha256", ...)` at `bootstrap-v1.php:222`. Add a focused CI test that POSTs a real compressed package with a valid SHA-256 checksum, verifies HTTP 200, and confirms the backend directory was replaced. Add a test that supplies a valid checksum and confirms the hash verification call succeeds.

### CI02 — Require a checksum before bootstrap mutation
- Severity: High
- Confidence: Probable
- Contract at risk: Bootstrap POST must require a valid checksum; the package must be verified before mutation, otherwise operator upload or storage modification can bypass the detached SHA-256 trust check.
- Evidence: `backend/bootstrap-runner/bootstrap-v1.php:222-227`
- Reproduction or verification: static code-path trace shows the `if (! empty($checksum) && $checksum !== ...)` guard skips verification when checksum is absent/empty. Once the critical `hash_file` fix is applied, this becomes an exploitable bypass.
- Existing coverage: None — no test exercises the path where checksum is supplied but the hash call fails.
- Coverage gap: No test confirms that a missing or empty checksum causes the install to abort.
- Recommendation: Remove the empty-checksum bypass at `bootstrap-v1.php:222-224` so the install always requires and validates checksums. Add a test for missing, empty, and malformed hex checksums plus a non-matching checksum.

### CI03 — Package `.env.example` in backend bootstrap artifacts
- Severity: Critical
- Confidence: Verified
- Contract at risk: The bootstrap workflow must produce a package that includes `backend/.env.example` so the install step has the required template.
- Evidence: `.github/workflows/build-bootstrap.yml:126-143,185`
- Reproduction or verification: `rsync -ani` at audit root reported `backend/.env.example: skipping excluded file`, while the workflow later verifies `.env.example` must be present in the ZIP at `build-bootstrap.yml:185`. Every bootstrap build reaches the critical-member loop with the required member absent and fails before artifact upload.
- Existing coverage: None found for this workflow path.
- Coverage gap: No CI test exercises the workflow's packaging exclusions against the required-member checklist.
- Recommendation: Replace the `*.env*` exclusion at `build-bootstrap.yml:126-127` with a pattern that excludes `.env`, `.env.local`, `.env.production`, and other non-template variants while keeping `.env.example`. Add or restore the `rsync --include='.env.example'` directive before the generic exclusion. Add a build step that verifies the generated ZIP contains every entry in the required-member checklist at `:185` before artifact upload.

### CI04 — Pin actions used to construct bootstrap artifacts
- Severity: High
- Confidence: Probable
- Contract at risk: The bootstrap build workflow must use immutable, reviewed action versions when constructing deployable artifacts; mutable major tags risk supply-chain injection.
- Evidence: `.github/workflows/build-bootstrap.yml:33-38,58,197`
- Reproduction or verification: static inspection — `actions/checkout@v4`, `shivammathur/setup-php@v2`, and `actions/upload-artifact@v4` are major-version mutable tags. The release workflow and validation CI jobs use full-SHA pins for the same actions.
- Existing coverage: Not applicable (workflow-level configuration).
- Coverage gap: No automated pinning check exists for bootstrap workflow actions.
- Recommendation: Replace the three mutable action references with full-SHA pins matching the pinned hashes already used in `release.yml` and `backend.yml`. Add `actionlint` or a similar CI step that rejects any non-pinned action reference in workflow files under `.github/workflows/`.

### CI05 — Pin identity across bootstrap build dispatch inputs
- Severity: High
- Confidence: Probable
- Contract at risk: The bootstrap package provenance must record a verified version/commit pairing; unvalidated dispatch inputs allow any operator to tag a package with a version that never existed.
- Evidence: `.github/workflows/build-bootstrap.yml:3-13,29-31,101-111`
- Reproduction or verification: static trace — the validation step at `:40-55` proves only SHA length and semver syntax, not that the supplied `source_version` equals the checked-out commit's `VERSION` tag. No protected environment or approval gate is declared.
- Existing coverage: Not applicable.
- Coverage gap: No automated proof ties the two dispatch inputs together.
- Recommendation: Add a validation step after checkout that reads `VERSION` from the checked-out commit and compares it with the dispatch `source_version`, failing the build if they differ. Require a protected environment approval gate for the `workflow_dispatch` event in the bootstrap workflow.

### CI06 — Verify runner deletion before reporting bootstrap completion
- Severity: Medium
- Confidence: Probable
- Contract at risk: The bootstrap runner must not report terminal success unless it can confirm its own file was deleted; otherwise the privileged endpoint remains present after a false positive.
- Evidence: `backend/bootstrap-runner/bootstrap-v1.php:321-340`
- Reproduction or verification: static code-path trace at `bootstrap-v1.php:325,340` — `@unlink(__FILE__)` suppresses failure, and the runner unconditionally returns HTTP 200 with `runner_self_deleted: true`.
- Existing coverage: None.
- Coverage gap: No test exercises the unwritable-runner path.
- Recommendation: After `unlink(__FILE__)`, check for the file's continued existence with `file_exists(__FILE__)` and abort with HTTP 500 if the runner cannot be deleted. Add a test that makes the runner file read-only and confirms the install aborts.

### CI07 — Wire the release request budget into CMS transport calls
- Severity: Medium
- Confidence: Probable
- Contract at risk: Release builds making signed CMS requests must observe the configured attempt/per-minute budget, otherwise the ledger and status check are no-ops.
- Evidence: `.github/workflows/release.yml:275-301`; `frontend/scripts/build-ledger.mjs:162`; `frontend/src/lib/cms-transport.ts:595,661`
- Reproduction or verification: static trace — `createBudgetObserver` is defined only in `build-ledger.mjs:162` and no production caller passes it to the transport's optional `onAttempt` hook. The release job resets the ledger before `next build` (`release.yml:277`) and later runs only a status check at `:299-301`.
- Existing coverage: None.
- Coverage gap: No build-time test verifies that the budget observer is actually wired into transport during release builds.
- Recommendation: Wire the `createBudgetObserver` into `cms-transport.ts` when `BUILD_BUDGET_TOTAL` or `BUILD_BUDGET_PER_MINUTE` is set to a positive value. Add a build-smoke test that verifies the ledger populates with at least one attempt entry after a build.

### CI08 — Run `composer audit` in the release validation gate
- Severity: Medium
- Confidence: Verified
- Contract at risk: The release gate must reject builds that carry Composer vulnerabilities affecting production, just as the per-push CI already does.
- Evidence: `.github/workflows/release.yml:41-95` versus `.github/workflows/backend.yml:82`
- Reproduction or verification: static diff — release gate runs Pint and PHPUnit but never `composer audit --no-interaction`. The production build step at `:244` uses `composer install --no-dev` with the same lockfile, so vulnerabilities satisfying the lock are shipped.
- Existing coverage: Only per-push CI (`backend.yml:82`) runs the audit.
- Coverage gap: No production-gate audit check exists.
- Recommendation: Add `composer audit --no-interaction` (or `composer audit --locked`) to the release validation gate before the matrix job runs.

### CI09 — Align the canonical production origin across template and documentation
- Severity: Medium
- Confidence: Probable
- Contract at risk: The CORS, preview URLs, session state, Sanctum auth, and updater frontend path must use the production frontend origin; a template defaulting to `test.pn-tanahgrogot.go.id` produces a misconfigured cPanel deployment.
- Evidence: `ops/cpanel.env.template:11-22,60,99` versus `ops/ENVIRONMENT.md:7,19,37,49,70`
- Reproduction or verification: static comparison — the template sets APP_URL, SANCTUM_STATEFUL_DOMAINS, CORS_ALLOWED_ORIGINS, and UPDATER_FRONTEND_URL to the test domain. ENVIRONMENT.md defines the canonical production frontend as `pn-tanahgrogot.go.id` with subdomains.
- Existing coverage: None.
- Coverage gap: No automated test verifies the template matches the canonical documentation.
- Recommendation: Update `cpanel.env.template` to use `pn-tanahgrogot.go.id` as the production origin and include all documented subdomains in SANCTUM_STATEFUL_DOMAINS. Add a CI step that diffs the template's APP_URL against ENVIRONMENT.md and fails if they diverge.

## Baseline failure attribution

- **Composer test exits 127**: Inherited; CI/release owns `backend/composer.json` but the relative preflight path is not a new delta defect. Remediation is editing the `test` script to use `bash "$REPO_ROOT/ops/scripts/preflight.sh"`.
- **Pint on `backend/bootstrap-runner/bootstrap-v1.php`**: CI/release-owned; the new runner has Pint formatting violations. Classified as a style gate failure; does not warrant a separate finding beyond the CI01/CI02 functional defects.
- **Bun audit 35 advisories**: Pre-existing lockfile risk. The critical vitest advisory (GHSA-5xrq-8626-4rwp) affects development tooling only. dompurify and tiptap chains do reach bundled output; these are pre-existing risk, not delta-introduced. No delta-scoped finding warranted, but the gate remains failed.

## UNVERIFIED

- Package TAR symlink/hardlink behavior during `cpanel-package.sh` archive construction and extraction.
- Whether extracted-member verification covers every member, not just the selected manifest/checksum paths.
- Whether the bootstrap runner self-deletion test (CI06) can be meaningfully tested in CI without root/privileged filesystem access.
