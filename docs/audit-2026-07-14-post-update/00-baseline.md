# Mechanical Baseline

## Frozen audit contract

- Base commit: `98c9419b7973e32c2607eed11fc42dce10850228`
- Target commit: `de089743f69059aabebd31e9a928346dfd630c30`
- Diff mode: `--no-renames`
- Expected changed paths: `208`
- Active-checkout exclusion: `docs/audit-2026-07-14-post-update/**`

## Tag observation

`refs/tags/v1.3.1` resolved to `4127bc803431703c89f43744a7fd786c232ea156` during setup, not the authoritative base commit. The audit remains pinned to the immutable plan pair. Evidence: `git rev-parse --verify refs/tags/v1.3.1^{commit}` and direct `git rev-parse --verify` calls for both pinned commits on 2026-07-14.

## Changed-path ownership ledger

First-match ownership rules produced the required one-owner mapping.

| Owner | Count |
|---|---:|
| Security | 29 |
| CI/release | 27 |
| Updater | 72 |
| Frontend | 80 |
| **Total** | **208** |

### Path mapping

| Owner | Status | Path |
|---|---|---|
| CI/release | `M` | `.github/workflows/backend.yml` |
| CI/release | `A` | `.github/workflows/build-bootstrap.yml` |
| CI/release | `M` | `.github/workflows/frontend.yml` |
| CI/release | `M` | `.github/workflows/release.yml` |
| CI/release | `A` | `.learnings/ERRORS.md` |
| CI/release | `A` | `.learnings/FEATURE_REQUESTS.md` |
| CI/release | `A` | `.learnings/LEARNINGS.md` |
| CI/release | `D` | `Daily/2026-04-07-audit-log-debug.md` |
| CI/release | `D` | `Daily/2026-04-07-cms-finalization.md` |
| CI/release | `D` | `Daily/2026-04-07.md` |
| CI/release | `D` | `Projects/web-cms/audit-log-implementation.md` |
| CI/release | `D` | `Projects/web-cms/project-status.md` |
| CI/release | `D` | `backend/.atlas/atlas.db` |
| CI/release | `D` | `backend/.atlas/atlas.db-shm` |
| CI/release | `D` | `backend/.atlas/atlas.db-wal` |
| Security | `M` | `backend/.env.example` |
| Security | `A` | `backend/app/Console/Commands/ValidateApiCredentialsCommand.php` |
| Updater | `A` | `backend/app/Filament/Pages/CutoverControl.php` |
| Updater | `A` | `backend/app/Http/Controllers/Admin/CutoverNonceController.php` |
| Security | `M` | `backend/app/Http/Controllers/Api/V1/Public/HealthController.php` |
| Security | `A` | `backend/app/Http/Middleware/CutoverNonceProvenance.php` |
| Security | `A` | `backend/app/Http/Middleware/StabilizeSessionForTesting.php` |
| Security | `M` | `backend/app/Http/Middleware/ValidateApiSignature.php` |
| Updater | `M` | `backend/app/Jobs/RunSystemUpdate.php` |
| Updater | `M` | `backend/app/Services/Updater/ArtifactDownloader.php` |
| Updater | `M` | `backend/app/Services/Updater/BackupManager.php` |
| Updater | `M` | `backend/app/Services/Updater/GitHubReleaseClient.php` |
| Updater | `M` | `backend/app/Services/Updater/ReleaseInstaller.php` |
| Updater | `M` | `backend/app/Services/Updater/RollbackManager.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/AtomicFile.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/BackendOperationPurpose.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/BackendProbe.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/BackendStagingPlan.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/BootstrapManifest.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/BootstrapService.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/ClaimOutcome.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/ControlPlaneException.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/ControlRoot.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/DirectoryIdentity.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/DirectoryRole.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/ExternalFlock.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/FaultInjection.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/FrontendOperationService.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/FrontendStageValidator.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/InventoryDigest.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/Journal.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/JournalPhase.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/LayoutMap.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/LayoutType.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/LegacyInterop.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/LifecycleStatus.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/LivenessProbe.php` |
| Security | `A` | `backend/app/Services/Updater/V2/NonceAuthority.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/PackageManifestValidator.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/PathValidator.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/PostRenameAction.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/RecoveryMarker.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/SchemaCommandExecutionFailed.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/SchemaLifecycle.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/SchemaMigrationState.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/SchemaRecoveryRequired.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/StartVerifier.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/TokenClaim.php` |
| Updater | `A` | `backend/app/Services/Updater/V2/TokenState.php` |
| Updater | `M` | `backend/app/Services/Updater/VersionChecker.php` |
| Security | `A` | `backend/app/Support/ApiSignature/ApiCredentials.php` |
| Security | `A` | `backend/app/Support/ApiSignature/CanonicalQuery.php` |
| Security | `A` | `backend/app/Support/ApiSignature/MalformedQueryException.php` |
| CI/release | `A` | `backend/bootstrap-runner/bootstrap-v1.php` |
| Security | `M` | `backend/bootstrap/app.php` |
| Security | `M` | `backend/config/app.php` |
| Security | `M` | `backend/config/cors.php` |
| Updater | `M` | `backend/config/updater.php` |
| Updater | `A` | `backend/resources/views/filament/pages/cutover-control.blade.php` |
| Security | `M` | `backend/routes/web.php` |
| Security | `M` | `backend/tests/Concerns/SignsApiRequests.php` |
| Updater | `A` | `backend/tests/Feature/Filament/CutoverControlTest.php` |
| Security | `A` | `backend/tests/Feature/Middleware/ValidateApiSignatureBuildV1Test.php` |
| Updater | `M` | `backend/tests/Feature/Updater/CpanelReleaseInstallerTest.php` |
| Updater | `A` | `backend/tests/Feature/Updater/LegacySmokeLockTest.php` |
| Updater | `A` | `backend/tests/Feature/Updater/V2/ActivationFaultMatrixTest.php` |
| Updater | `A` | `backend/tests/Feature/Updater/V2/AdversarialIdentityTest.php` |
| Updater | `A` | `backend/tests/Feature/Updater/V2/AtomicFileTest.php` |
| Updater | `A` | `backend/tests/Feature/Updater/V2/BackendStagingPlanTest.php` |
| Updater | `A` | `backend/tests/Feature/Updater/V2/BootstrapRunnerTest.php` |
| Updater | `A` | `backend/tests/Feature/Updater/V2/BootstrapServiceStagingTest.php` |
| Updater | `A` | `backend/tests/Feature/Updater/V2/ClaimTupleTest.php` |
| Updater | `A` | `backend/tests/Feature/Updater/V2/CombinedOrchestrationContractTest.php` |
| Updater | `A` | `backend/tests/Feature/Updater/V2/Concerns/HasV2FrontendSandbox.php` |
| Updater | `A` | `backend/tests/Feature/Updater/V2/Concerns/InteractsWithBrowserSession.php` |
| Updater | `A` | `backend/tests/Feature/Updater/V2/ConcurrencyTest.php` |
| Updater | `A` | `backend/tests/Feature/Updater/V2/ControlRootTest.php` |
| Security | `A` | `backend/tests/Feature/Updater/V2/CutoverHttpTest.php` |
| Updater | `A` | `backend/tests/Feature/Updater/V2/DispatchLegacyLockTest.php` |
| Updater | `A` | `backend/tests/Feature/Updater/V2/InventoryDigestTest.php` |
| Updater | `A` | `backend/tests/Feature/Updater/V2/JournalIdentityTest.php` |
| Updater | `A` | `backend/tests/Feature/Updater/V2/LayoutMapTest.php` |
| Updater | `A` | `backend/tests/Feature/Updater/V2/LegacyInteropTest.php` |
| Updater | `A` | `backend/tests/Feature/Updater/V2/LockBoundaryTest.php` |
| Security | `A` | `backend/tests/Feature/Updater/V2/NonceAuthorityTest.php` |
| Updater | `A` | `backend/tests/Feature/Updater/V2/PackageManifestValidatorTest.php` |
| Updater | `A` | `backend/tests/Feature/Updater/V2/ProductionRuntimeProofTest.php` |
| Updater | `A` | `backend/tests/Feature/Updater/V2/RollbackFaultMatrixTest.php` |
| Updater | `A` | `backend/tests/Feature/Updater/V2/SchemaLifecycleTest.php` |
| Updater | `A` | `backend/tests/Feature/Updater/V2/VisibilityBoundaryTest.php` |
| Security | `A` | `backend/tests/Unit/Support/ApiSignature/ApiCredentialsTest.php` |
| Security | `A` | `backend/tests/Unit/Support/ApiSignature/CanonicalQueryTest.php` |
| Security | `A` | `backend/tests/Unit/Support/ApiSignature/SignatureFixtureTest.php` |
| Updater | `A` | `backend/tests/Unit/Updater/V2/PathValidatorTest.php` |
| Security | `A` | `fixtures/api-signature/canonical-query.json` |
| CI/release | `D` | `footer-1024px.png` |
| CI/release | `D` | `footer-640px.png` |
| Frontend | `D` | `frontend/.atlas/atlas.db` |
| Frontend | `D` | `frontend/.atlas/atlas.db-shm` |
| Frontend | `D` | `frontend/.atlas/atlas.db-wal` |
| Frontend | `D` | `frontend/.claude/settings.local.json` |
| Frontend | `A` | `frontend/.env.example` |
| Frontend | `M` | `frontend/.env.production.example` |
| Frontend | `M` | `frontend/.gitignore` |
| Frontend | `D` | `frontend/.plans/2026-04-14-gallery-redesign 2.md` |
| Frontend | `D` | `frontend/.plans/2026-04-14-gallery-redesign.md` |
| Frontend | `D` | `frontend/1024-homepage.png` |
| Frontend | `D` | `frontend/1280-berita.png` |
| Frontend | `D` | `frontend/1280-home-final.png` |
| Frontend | `D` | `frontend/1280-homepage.png` |
| Frontend | `D` | `frontend/375-home-final.png` |
| Frontend | `D` | `frontend/375-homepage.png` |
| Frontend | `D` | `frontend/768-homepage.png` |
| Frontend | `M` | `frontend/README.md` |
| Frontend | `D` | `frontend/berita-after-fix.png` |
| Frontend | `D` | `frontend/berita-fresh-1280.png` |
| CI/release | `M` | `frontend/bun.lock` |
| Frontend | `D` | `frontend/cms-sidebar-v2.png` |
| Frontend | `D` | `frontend/docs/superpowers/specs/2026-05-01-maintenance-page-design.md` |
| Frontend | `D` | `frontend/mobile-check.png` |
| Frontend | `D` | `frontend/mobile-portrait-maintenance.png` |
| Frontend | `M` | `frontend/next-env.d.ts` |
| Frontend | `M` | `frontend/next.config.ts` |
| CI/release | `M` | `frontend/package.json` |
| Frontend | `A` | `frontend/plan-mobile-menu-fix.md` |
| Frontend | `D` | `frontend/prestasi-current-full.png` |
| Frontend | `A` | `frontend/scripts/build-ledger.mjs` |
| Frontend | `A` | `frontend/scripts/check-client-boundary.mjs` |
| Frontend | `A` | `frontend/scripts/check-isr-manifest.mjs` |
| Frontend | `M` | `frontend/scripts/run-scan.ts` |
| Frontend | `A` | `frontend/scripts/scan-secrets.mjs` |
| Frontend | `M` | `frontend/src/app/(public)/artikel/[slug]/page.tsx` |
| Frontend | `M` | `frontend/src/app/(public)/berita/[slug]/page.tsx` |
| Frontend | `M` | `frontend/src/app/(public)/halaman/[slug]/page.tsx` |
| Frontend | `M` | `frontend/src/app/(public)/jadwal-sidang/page.tsx` |
| Frontend | `M` | `frontend/src/app/(public)/kegiatan/[slug]/page.tsx` |
| Frontend | `M` | `frontend/src/app/(public)/layout.tsx` |
| Frontend | `M` | `frontend/src/app/(public)/lelang/[slug]/page.tsx` |
| Frontend | `M` | `frontend/src/app/(public)/liputan/[slug]/page.tsx` |
| Frontend | `M` | `frontend/src/app/(public)/pencarian/page.tsx` |
| Frontend | `M` | `frontend/src/app/(public)/pengumuman/[slug]/page.tsx` |
| Frontend | `M` | `frontend/src/app/(public)/prestasi/[slug]/page.tsx` |
| Frontend | `M` | `frontend/src/app/(public)/preview/pages/[id]/page.tsx` |
| Frontend | `M` | `frontend/src/app/(public)/preview/posts/[id]/page.tsx` |
| Frontend | `M` | `frontend/src/app/(public)/relaas/[slug]/page.tsx` |
| Frontend | `M` | `frontend/src/app/(public)/status/page.tsx` |
| Frontend | `M` | `frontend/src/app/(public)/ucapan/[slug]/page.tsx` |
| Frontend | `A` | `frontend/src/app/api/public/jadwal-sidang/route.test.ts` |
| Frontend | `A` | `frontend/src/app/api/public/jadwal-sidang/route.ts` |
| Frontend | `A` | `frontend/src/app/api/public/rss/route.test.ts` |
| Frontend | `A` | `frontend/src/app/api/public/rss/route.ts` |
| Frontend | `M` | `frontend/src/app/cms/dashboard/rss-feeds/page.tsx` |
| Frontend | `M` | `frontend/src/app/cms/dashboard/sipp-schedules/page.tsx` |
| Frontend | `M` | `frontend/src/app/maintenance/layout.tsx` |
| Frontend | `M` | `frontend/src/app/maintenance/page.tsx` |
| Frontend | `M` | `frontend/src/components/cms/gallery-batch-editor.tsx` |
| Frontend | `M` | `frontend/src/components/cms/gallery-editor.tsx` |
| Frontend | `M` | `frontend/src/components/cms/post-editor.tsx` |
| Frontend | `M` | `frontend/src/components/jadwal-sidang-widget.tsx` |
| Frontend | `M` | `frontend/src/components/public-pages.tsx` |
| Frontend | `M` | `frontend/src/components/rss-sidebar-widget.tsx` |
| Frontend | `M` | `frontend/src/components/rss-widget.tsx` |
| Security | `A` | `frontend/src/lib/api-config.test.ts` |
| Security | `A` | `frontend/src/lib/api-config.ts` |
| Security | `A` | `frontend/src/lib/canonical-query.test.ts` |
| Security | `A` | `frontend/src/lib/canonical-query.ts` |
| Frontend | `M` | `frontend/src/lib/cms-admin-client.ts` |
| Frontend | `A` | `frontend/src/lib/cms-browser-client.test.ts` |
| Frontend | `A` | `frontend/src/lib/cms-browser-client.ts` |
| Frontend | `M` | `frontend/src/lib/cms-client.test.ts` |
| Frontend | `M` | `frontend/src/lib/cms-client.ts` |
| Frontend | `M` | `frontend/src/lib/cms-mappers.ts` |
| Security | `A` | `frontend/src/lib/cms-transport.build-v1.test.ts` |
| Security | `A` | `frontend/src/lib/cms-transport.test.ts` |
| Security | `A` | `frontend/src/lib/cms-transport.ts` |
| Frontend | `M` | `frontend/src/lib/cms-types.ts` |
| Frontend | `A` | `frontend/src/lib/public-route-classification.test.ts` |
| Frontend | `M` | `frontend/src/lib/scan/api-health-checker.ts` |
| Frontend | `M` | `frontend/src/lib/scan/types.ts` |
| Frontend | `A` | `frontend/src/lib/server-client-boundary.test.ts` |
| Frontend | `A` | `frontend/src/proxy.test.ts` |
| Frontend | `M` | `frontend/src/proxy.ts` |
| Frontend | `D` | `frontend/utility-bar-final-375.png` |
| Frontend | `D` | `frontend/utility-bar-mobile-375-v2.png` |
| Frontend | `D` | `frontend/utility-bar-mobile-375.png` |
| Frontend | `M` | `frontend/vitest.setup.tsx` |
| CI/release | `A` | `node_modules/.vite/vitest/da39a3ee5e6b4b0d3255bfef95601890afd80709/results.json` |
| CI/release | `M` | `ops/CPANEL_DEPLOYMENT.md` |
| CI/release | `M` | `ops/DEPLOYMENT.md` |
| CI/release | `M` | `ops/ENVIRONMENT.md` |
| CI/release | `M` | `ops/cpanel.env.template` |
| CI/release | `A` | `ops/scripts/backend-inventory-digest.php` |
| CI/release | `M` | `ops/scripts/cpanel-package.sh` |

Evidence: `git diff --name-status --no-renames 98c9419b7973e32c2607eed11fc42dce10850228 de089743f69059aabebd31e9a928346dfd630c30`; matcher result `Security=29`, `CI/release=27`, `Updater=72`, `Frontend=80`, `total=208`, `unowned=0`.
## Isolation and prerequisites

- Detached worktree: `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree`
- Observed HEAD: `de089743f69059aabebd31e9a928346dfd630c30` via `git -C <AUDIT_ROOT> rev-parse HEAD`.
- Cleanup supervisor: `post-update-audit-cleanup`, readiness matched `AUDIT_CLEANUP_READY`.
- Dependency reuse: `DEPENDENCIES_READY=1`; all four active manifests/locks matched the pinned target byte-for-byte, and `backend/vendor` plus `frontend/node_modules` were copied into the disposable worktree.
- `git diff --check --no-renames` exited `2`: `frontend/src/lib/cms-transport.test.ts:527: new blank line at EOF.` and `frontend/src/lib/cms-types.ts:536: new blank line at EOF.` Both paths are Frontend-owned. This required check is evidence but is not one of the final readiness policy’s enumerated release-blocking gates; final treatment depends on the frontend review and critic disposition.
- `git diff --no-renames ... -- backend/phpstan-baseline.neon` exited `0` with no output; the pinned delta adds no PHPStan-baseline suppression.
## Mechanical baseline

All gates ran at `de089743f69059aabebd31e9a928346dfd630c30`. Raw logs and machine-readable metadata were captured under `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/.audit-results/`; `results.tsv` contains 19 primary rows plus the two conditionally authorized backend fallback rows, with a raw log for every row.

| Gate | Working directory | Exact command | Exit | Result | Observed evidence |
|---|---|---|---:|---|---|
| Composer validation | `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/backend` | `composer validate --strict --no-interaction` | 0 | **PASS** | Valid Composer manifest. Raw log: `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/.audit-results/logs/backend-composer-validate.log`. |
| Composer audit | `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/backend` | `composer audit --no-interaction` | 0 | **PASS** | No Composer security advisories. Raw log: `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/.audit-results/logs/backend-composer-audit.log`. |
| Pint | `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/backend` | `./vendor/bin/pint --test` | 1 | **FAIL** | FAIL: 443 files checked; 1 style issue in `backend/bootstrap-runner/bootstrap-v1.php`. Raw log: `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/.audit-results/logs/backend-pint.log`. |
| PHPStan | `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/backend` | `./vendor/bin/phpstan analyse --memory-limit=1G --no-progress` | 1 | **FAIL** | FAIL: 323 errors; focused changed signing middleware check reproduces 2 `function.alreadyNarrowedType` errors at lines 101 and 155. Raw log: `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/.audit-results/logs/backend-phpstan.log`. |
| Backend full suite (configured) | `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/backend` | `composer test` | 127 | **FAIL** | FAIL: configured script resolves nonexistent `backend/ops/scripts/preflight.sh` (exit 127). Raw log: `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/.audit-results/logs/backend-composer-test.log`. |
| Bun audit | `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/frontend` | `bun audit` | 1 | **FAIL** | FAIL: 35 advisories: 1 critical, 7 high, 20 moderate, 7 low. Raw log: `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/.audit-results/logs/frontend-bun-audit.log`. |
| ESLint | `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/frontend` | `bun run lint` | 0 | **PASS** | PASS with 25 warnings and 0 errors. Raw log: `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/.audit-results/logs/frontend-lint.log`. |
| TypeScript | `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/frontend` | `bun run typecheck` | 0 | **PASS** | PASS; `tsc --noEmit`. Raw log: `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/.audit-results/logs/frontend-typecheck.log`. |
| Vitest | `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/frontend` | `bun run test` | 0 | **PASS** | PASS: 23 files, 188 tests. Raw log: `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/.audit-results/logs/frontend-test.log`. |
| Validation build | `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/frontend` | `CI=true NEXT_PHASE=phase-production-build BACKEND_API_SHARED_SECRET=<synthetic-a{64}> BACKEND_API_BUILD_SHARED_SECRET=<synthetic-b{64}> BACKEND_API_KEY_ID=build-v1 BACKEND_API_BASE_URL=http://localhost:8000/api/v1/public NEXT_PUBLIC_BACKEND_API_BASE_URL=http://localhost:8000/api/v1 CI_ALLOW_EMPTY_CMS_PRERENDER=1 bun run build` | 0 | **PASS** | PASS: Next.js 16.2.6 production build, 61 static pages generated. Raw log: `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/.audit-results/logs/frontend-build.log`. |
| Client boundary guard | `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/frontend` | `bun run check:client-boundary` | 0 | **PASS** | PASS: 88 static files; no transport/HMAC/secret markers. Raw log: `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/.audit-results/logs/frontend-client-boundary.log`. |
| ISR manifest guard | `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/frontend` | `bun run check:isr-manifest` | 0 | **PASS** | PASS: source classification and prerender inventory consistent. Raw log: `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/.audit-results/logs/frontend-isr-manifest.log`. |
| Synthetic secret scan | `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/frontend` | `BACKEND_API_SHARED_SECRET=<synthetic-a{64}> BACKEND_API_BUILD_SHARED_SECRET=<synthetic-b{64}> bun run scan:secrets` | 0 | **PASS** | PASS: both synthetic secret canaries absent from `.next/static`, `.next/server`, and `.next/standalone`. Raw log: `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/.audit-results/logs/frontend-secret-scan.log`. |
| Bootstrap runner PHP syntax | `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree` | `php -l backend/bootstrap-runner/bootstrap-v1.php` | 0 | **PASS** | PASS: no PHP syntax errors. Raw log: `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/.audit-results/logs/syntax-bootstrap-runner.log`. |
| Ops bootstrap PHP syntax | `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree` | `php -l ops/bootstrap/migrate.php` | 0 | **PASS** | PASS: no PHP syntax errors. Raw log: `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/.audit-results/logs/syntax-ops-bootstrap.log`. |
| cPanel package shell syntax | `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree` | `bash -n ops/scripts/cpanel-package.sh` | 0 | **PASS** | PASS: shell syntax. Raw log: `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/.audit-results/logs/syntax-cpanel-package.log`. |
| cPanel deploy shell syntax | `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree` | `bash -n ops/scripts/cpanel-deploy.sh` | 0 | **PASS** | PASS: shell syntax. Raw log: `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/.audit-results/logs/syntax-cpanel-deploy.log`. |
| cPanel preflight shell syntax | `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree` | `bash -n ops/scripts/cpanel-preflight.sh` | 0 | **PASS** | PASS: shell syntax. Raw log: `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/.audit-results/logs/syntax-cpanel-preflight.log`. |
| Repository preflight shell syntax | `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree` | `bash -n ops/scripts/preflight.sh` | 0 | **PASS** | PASS: shell syntax. Raw log: `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/.audit-results/logs/syntax-preflight.log`. |
| Backend preflight fallback | `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/backend` | `bash "$AUDIT_ROOT/ops/scripts/preflight.sh"` | 0 | **PASS** | PASS: root preflight completed and regenerated disposable Laravel caches. Raw log: `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/.audit-results/logs/backend-preflight-fallback.log`. |
| Backend Artisan suite fallback | `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/backend` | `php -d memory_limit=1G "$AUDIT_ROOT/backend/artisan" test` | 255 | **FAIL** | FAIL: exact documented Artisan command exits 255. Focused SIPP method fails 401 versus expected 200; later suite execution reports a 128 MiB memory-exhaustion fatal inside V2 artifact construction despite the command-line `1G` request. The override source is not yet proven. Full exact counts are unavailable because fatal termination prevents the summary. Raw log: `/var/folders/23/hh55t78x5m9_gd3jqpq3wd040000gn/T/web-cms-audit-de089743.o1bveqif/worktree/.audit-results/logs/backend-artisan-test-fallback-corrected.log`. |

### Baseline failure attribution and diagnostic leads

- **Configured backend suite — pinned repository defect.** `backend/composer.json:54-56` invokes `bash ops/scripts/preflight.sh` from the `backend/` working directory; the exact configured command exits 127 because that relative path does not exist. The plan-authorized absolute preflight fallback passes.
- **Backend Artisan suite — failed pinned gate; Security and Updater reviewers own final attribution.** The exact documented fallback exits 255 before a final count. A single-method reproduction, `php -d memory_limit=1G artisan test --filter=test_sipp_sync_populates_public_schedule_endpoint`, deterministically returns 401 instead of 200 at `backend/tests/Feature/IntegrationSyncTest.php:109-111`. The failing helper is `backend/tests/Concerns/SignsApiRequests.php:10-25`; this changed Security-owned test boundary signs only path/body while the changed verifier owns additional protocol behavior. The full run later reports `Allowed memory size of 134217728 bytes exhausted` while `backend/tests/Feature/Updater/V2/Concerns/HasV2FrontendSandbox.php:211-214` compresses a test package. Why the process reports 128 MiB despite the command-line `1G` request is `UNVERIFIED`; no product-defect attribution follows from that fatal alone.
- **PHPStan — failed pinned gate; finding status pending owner/critic review.** Full analysis reports 323 diagnostics, which are not assumed to be delta defects. Focused analysis of changed signing files observes two `function.alreadyNarrowedType` diagnostics in `backend/app/Http/Middleware/ValidateApiSignature.php:101,155`. The Security reviewer must decide whether they represent a concrete defect, a changed-code quality failure only, or no reportable finding.
- **Pint — failed pinned gate.** Pint reports one changed CI/release-owned file, `backend/bootstrap-runner/bootstrap-v1.php`, with formatter violations; CI/release and the critic determine finding status.
- **Bun audit — failed pinned gate; reachability pending CI/release review.** `bun audit` reports 35 advisories: 1 critical, 7 high, 20 moderate, and 7 low. CI/release must determine runtime/development reachability and whether any advisory is delta-scoped before publishing a finding.
- **Diff whitespace — frontend-owned defect lead, not an enumerated release-blocking gate.** `git diff --check --no-renames` reports a new blank line at EOF in `frontend/src/lib/cms-transport.test.ts:527` and `frontend/src/lib/cms-types.ts:536`.

### Code-review graph baseline

- `get_minimal_context` observed `0 nodes, 0 edges across 0 files`, risk `0.00`.
- `detect_changes` enumerated all 208 changed paths but returned `0 changed functions`, `0 affected flows`, and `0 test gaps`. This graph is incomplete for the disposable worktree and provides no clean evidence; domain reviewers must verify gaps against source and tests.
- `get_impact_radius` likewise enumerated 208 changed paths but returned `0 nodes directly changed`, `0 nodes impacted`, and `0 additional files affected` at depth 3. It is retained as an incomplete advisory result, not evidence of low impact.
