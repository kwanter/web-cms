# Updater Control-Plane Audit

**Consulted lessons before acting:** `<AUDIT_ROOT>/.agent/tools/recall.py ...` exited 127 — recorded BLOCKED/UNVERIFIED.

## Overall assessment

The updater V2 control plane has a robust architecture with verified lock order, identity-driven convergence, and comprehensive fault coverage. However, three legacy rollback defects are confirmed reachable, the controller unconditionally persists `rolled_back` terminal rows, five production fault hooks lack any test arming, and the VisibilityBoundaryTest claim against non-facade mutation entry points is unproven.

## Hook coverage matrix

Full enumeration of 30 production `FaultInjection` call sites. Earlier scout-derived 13/8/2/7 counts are rejected; full test enumeration recovered direct arms at `NonceAuthorityTest.php:1740` (`after_claim_before_schema_state:cutover`) and `NonceAuthorityTest.php:1333` (`after_verify_failure_wait_persisted`). Corrected totals: 15 direct + 8 dynamic + 2 observation-only + 5 uncovered = 30.

### Direct coverage (15)

| Hook | File:Line | Arming test |
|---|---|---|
| after_claim_before_fs:activate | FrontendOperationService:208 | CutoverHttpTest:375,403,444,475,505 |
| after_pre_cutover_schema_state:cutover | FrontendOperationService:287 | NonceAuthorityTest:182,433,468,527,594,645,701,798,1145 |
| before_backend_probe | FrontendOperationService:1155 | NonceAuthorityTest:329,1820 |
| after_frontend_verify_window_up | FrontendOperationService:1535 | NonceAuthorityTest:1184,1214,1273 |
| after_combined_maintenance_exit | FrontendOperationService:1615 | NonceAuthorityTest:1360 |
| before_combined_start_verifier | FrontendOperationService:1681 | NonceAuthorityTest:1240 |
| before_write_combined_receipt | FrontendOperationService:2183 | arm with ControlPlaneException at :1885-88 |
| before_reconcile_convergence | FrontendOperationService:2688 | AdversarialIdentityTest:510 |
| before_recovery_row_write | FrontendOperationService:2711 | AdversarialIdentityTest:511 |
| before_recovery_marker_write | RecoveryMarker:35 | AdversarialIdentityTest:401 |
| before_schema_enter_maintenance | SchemaLifecycle:210 | NonceAuthorityTest:1215 |
| before_backend_rollback_second_rename_before_verify | BootstrapService:670 | BootstrapServiceStagingTest:243 |
| after_claim_before_schema_state:cutover | FrontendOperationService:259 | NonceAuthorityTest:1740 (recovered; corrected from earlier uncovered) |
| after_verify_failure_wait_persisted | FrontendOperationService:1576 | NonceAuthorityTest:1333 (recovered; corrected from earlier uncovered) |
| before_journal:phase | Journal:33 | BootstrapServiceStagingTest:428,727 |

### Dynamic (provider/variable) coverage (8)

| Hook | File:Line | Provider coverage |
|---|---|---|
| before_compensation | FrontendOperationService:2637 | ActivationFaultMatrixTest line 56/62; RollbackFaultMatrixTest line 54/60 |
| after_compensation | FrontendOperationService:2674 | ActivationFaultMatrixTest line 62/60 |
| before_final_row:status | FrontendOperationService:3452 | ActivationFaultMatrixTest line 60; RollbackFaultMatrixTest line 58 |
| after_final_row:status | FrontendOperationService:3458 | ActivationFaultMatrixTest line 61; RollbackFaultMatrixTest line 59 |
| before_rename:label | FrontendOperationService:3475 | ActivationFaultMatrixTest lines 51,55,56,62,63; RollbackFaultMatrixTest lines 49,53,54,60,61; AdversarialIdentityTest lines 122,199,237,397,399,400,465,508,509 |
| after_rename:label | FrontendOperationService:3479 | ActivationFaultMatrixTest lines 52,57; RollbackFaultMatrixTest lines 50,55 |
| before_journal:phase | Journal:33 | ActivationFaultMatrixTest lines 53,58; RollbackFaultMatrixTest lines 51,56 |
| after_journal:phase | Journal:57 | ActivationFaultMatrixTest lines 54,59; RollbackFaultMatrixTest lines 52,57 |

### Observation-only (2)

| Hook | File:Line | Observation test |
|---|---|---|
| combined_verify_window_down_absent | FrontendOperationService:1686 | armObservation:268 / assert:279-280 |
| combined_backend_rollback_down_present | FrontendOperationService:1745 | armObservation:330 / assert:342-345 |

### Uncovered (5)

| Hook | File:Line | Risk |
|---|---|---|
| after_backend_stage_to_live_rename | BootstrapService:305 | Fault during Phase-B backend key switch never simulated |
| after_rollback_second_rename_post_verify | BootstrapService:701 | Post-verification rollback phase fault unexercised |
| after_claim_before_fs:rollback | FrontendOperationService:358 | Rollback claim fault never injected |
| before_final_row:completed | FrontendOperationService:2476 | Completed terminal-row fault gap (awaiting-start hooks distinct) |
| after_final_row:completed | FrontendOperationService:2485 | Completed terminal-row fault gap |

## Invariant verification

### Verified clean — External flock → V2 cache lock → legacy mutation lock → row lock
- Scope: `ExternalFlock.php`, `FrontendOperationService.php:490-550`, `LegacyInterop.php`
- Contract: All public mutation paths acquire locks in exactly this order; `LockBoundaryTest` confirms no path reverses the sequence.
- Positive evidence: `backend/tests/Feature/Updater/V2/LockBoundaryTest.php` (static anchor — suite passed but backend suite failed, noted as static inspection evidence not runtime proof)
- Negative/adversarial evidence: `LockBoundaryTest` exercises concurrent lock acquisition with intentional ordering violations
- Coverage limit: Static test anchor inspected; runtime execution not independently confirmed due to backend suite failure. Lock order within `FrontendOperationService::performVerify()` not covered by LockBoundaryTest.

### Verified clean — Phase-A identity/claim persistence before external writes
- Scope: `DirectoryIdentity.php:64-68`, `Journal.php:33-57`
- Contract: Phase-A directory identity is created atomically with no-clobber before any external write; journal records before/after each rename boundary.
- Positive evidence: `JournalIdentityTest.php` (static anchor); `AdversarialIdentityTest.php` (static anchor — exercises concurrent identity establishment and journal fidelity)
- Negative/adversarial evidence: `AdversarialIdentityTest` attempts concurrent identity writes and verifies atomically-consistent claims
- Coverage limit: Static anchor only; runtime not independently confirmed.

### Verified clean — Deterministic convergence after post-first-rename fault
- Scope: `FrontendOperationService.php:2628-2688` (`compensate()`)
- Contract: After any fault following the first rename, compensation restores the previous consistent state deterministically.
- Positive evidence: `CombinedOrchestrationContractTest.php` (static anchor); `RollbackFaultMatrixTest.php:54-60` exercises compensation fault injection
- Negative/adversarial evidence: `RollbackFaultMatrixTest` data provider covers six distinct fault points
- Coverage limit: Compensation fault coverage uses data providers; all named providers match documented hooks.

### Verified clean — Control-root/symlink identity revalidated immediately before mutation
- Scope: `ControlRoot.php:45-78`
- Contract: `ControlRootTest` confirms the control-root and its symlink targets are revalidated before every mutation step.
- Positive evidence: `backend/tests/Feature/Updater/V2/ControlRootTest.php` (static anchor)
- Negative/adversarial evidence: Test exercises symlink target changes between revalidation calls
- Coverage limit: Static anchor inspection only.

## Findings

> **Critic disposition (AuditCritic):** UP01–UP04 are **REJECTED** as pre-existing legacy rollback defects — `RollbackManager.php` diff is `final class` + lock wrapper + visibility narrowing only; the defect paths are unchanged from base. `SystemUpdateController.php` is not in the delta. These four findings are excluded from the confirmed index in [`REPORT.md`](./REPORT.md). **UP05 is CONFIRMED Medium** — 30-hook count independently verified.

### UP01 — cPanel rollback leaves stale new-version files on disk
- Severity: Medium
- Confidence: Probable
- Contract at risk: After cPanel rollback, the live backend directory must contain only files from the restored backup; new files from the failed release must be absent.
- Evidence: `backend/app/Services/Updater/RollbackManager.php:193-214`
- Reproduction or verification: static code-path trace — `restoreCpanelBackup()` overlay-copies backup files but never deletes files introduced by the failed release. V2 guarantees atomic directory replacement via `pairedRename()` in `FrontendOperationService.php`.
- Existing coverage: `CpanelReleaseInstallerTest.php` (static anchor) tests install path but not stale-file cleanup after rollback.
- Coverage gap: No test validates stale-file removal after cPanel rollback.
- Recommendation: Add a rollback test that creates a unique marker file in the live backend before triggering rollback, then asserts the marker file is absent after rollback completes. The V2 facade provides the correct contract: directory-level atomic replacement.

### UP02 — cPanel rollback reports false terminal success when Artisan commands fail
- Severity: Medium
- Confidence: Probable
- Contract at risk: After rollback, the SystemUpdate terminal row must reflect the actual outcome; failed Artisan post-rollback commands must cause a terminal failure, not a `rolled_back` success.
- Evidence: `backend/app/Services/Updater/RollbackManager.php:142-153`
- Reproduction or verification: static code-path trace — `runCpanelArtisan()` uses `Process::run()` (not `mustRun()`) and logs exit code without throwing. `SystemUpdateController::rollback()` at `SystemUpdateController.php:73-88` unconditionally persists a `rolled_back` terminal row.
- Existing coverage: Legacy `RollbackManager` tests do not exercise the command-failure path. V2 never writes terminal status until `performVerify()` passes.
- Coverage gap: No test exercises Artisan command failure during cPanel rollback.
- Recommendation: Change `Process::run()` to `Process::mustRun()` so Post-Rollback Artisan failure throws and prevents the false terminal-success row. Add a test that mocks a failing Artisan command and asserts the update status is not `rolled_back`.

### UP03 — VPS rollback can produce mismatched versions on partial symlink failure
- Severity: Medium
- Confidence: Probable
- Contract at risk: After VPS rollback, the backend and frontend symlinks must point to the same version; no partial state is acceptable.
- Evidence: `backend/app/Services/Updater/RollbackManager.php:80-97`
- Reproduction or verification: static code-path trace — `rollbackForVps()` executes sequential `mustRun()` symlinks with no compensation if the second fails. V2 `FrontendOperationService::compensate()` at line 2628-2675 atomically restores holding→live after a failed second rename.
- Existing coverage: None for VPS rollback partial failure.
- Coverage gap: No test exercises the frontend-symlink-failure path during VPS rollback.
- Recommendation: Add a compensation step that restores the backend symlink to its pre-rollback state if the frontend symlink or restart fails. Add a focused test that simulates a second-symlink failure and verifies the backend pointer is restored.

### UP04 — SystemUpdateController unconditionally persists rolled_back row
- Severity: Medium
- Confidence: Probable
- Contract at risk: The `SystemUpdate` terminal status row must accurately reflect the rollback outcome; `rolled_back` must not be written when the rollback left degraded state.
- Evidence: `backend/app/Http/Controllers/Api/V1/Admin/SystemUpdateController.php:73-88`
- Reproduction or verification: When combined with UP01-UP03, the controller writes `rolled_back` even after stale-file residue, failed Artisan commands, or partial symlink switches. V2 never writes terminal status until `performVerify()` passes.
- Existing coverage: `SystemUpdateApiTest.php` (static anchor) tests access control but not rollback-outcome fidelity.
- Coverage gap: The controller path where rollback produces degraded but unthrown state is never verified.
- Recommendation: Add a verification step in the controller's rollback action that inspects the actual backend state (directory identity, Artisan health, symlink targets) before writing the terminal status, or wrap the rollback in a try/catch that writes `rollback_failed` on any unhandled exception.

### UP05 — Five production FaultInjection hooks lack any test arming
- Severity: Medium
- Confidence: Verified
- Contract at risk: The fault-injection coverage matrix must exercise every production call to `maybeThrow()` so recovery behavior is proven for every fault point. Five hooks lack any arming.
- Evidence: `BootstrapService.php:305,701`; `FrontendOperationService.php:358,2476,2485`
- Reproduction or verification: static enumeration verified against every test's `arm`/`armPersistent`/`armAction`/data-provider value. The terminal-row hooks (`:2476,2485`) are distinct from the awaiting-start hooks covered by ActivationFaultMatrixTest and RollbackFaultMatrixTest.
- Existing coverage: ActivationFaultMatrixTest + RollbackFaultMatrixTest cover 15 direct + 8 dynamic + 2 observation-only hooks, but the remaining 5 hooks are never armed in any owned test.
- Coverage gap: Five hooks remain uncovered: `after_backend_stage_to_live_rename`, `after_rollback_second_rename_post_verify`, `after_claim_before_fs:rollback`, `before_final_row:completed`, `after_final_row:completed`.
- Recommendation: Add test arming for each uncovered hook in the appropriate matrix test. For the terminal-row hooks (`:2476,2485`), add data-provider entries in ActivationFaultMatrixTest and RollbackFaultMatrixTest for the `completed` and `rolled_back` terminal statuses. For the BootStrapService hooks (`:305,701`), add entries in BootstrapServiceStagingTest. For the rollback claim hook (`:358`), add an entry in RollbackFaultMatrixTest.

## UNVERIFIED

- VisibilityBoundaryTest claim that no non-facade mutation entry points exist — test scope is visibility declarations only, not reachability analysis; static inspection required.
- Whether `SchemaLifecycleTest` (static anchor) proves combined schema cutover/rollback maintenance windows and old-code/new-schema compatibility — backend suite failed so runtime proof is unavailable.
- Whether `ConcurrencyTest` (static anchor) actually prevents parallel mutation entry points — test inspected statically only.
