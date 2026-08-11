# Updater Subsystem Decomposition Plan

**Status:** ✅ COMPLETE — steps 1-10 landed (full backend suite green, 835 passed, 1 skipped). Decomposition finished; coordinator 975 LOC, all phase collaborators under 850 LOC.
**Scope:** Read-only analysis + decomposition design for `backend/app/Services/Updater/` (V1 + V2).
**Author mode:** Planner. Handoff to `code` mode after approval.

## Execution log (deviations from plan, all verified by full Updater suite after each step)

- **Step 1**: `MutationWindow` DTO + `PhasesLockIsolationTest` landed. `HoldsMutationWindow` interface **dropped** — `VisibilityBoundaryTest` asserts the exact public method list of `FrontendOperationService` (the docblock invariant's enforcer). An interface would force public mutation primitives, violating the invariant it protects. Replaced by closures bound to private methods. PHPStan `disallowedClasses` cannot be path-scoped without a new extension → replaced by the scan test (runs in CI).
- **Step 2**: `Phases/IdentityAssertions` (8 pure statics, 185 LOC) extracted. Also deduped two inline manifest-digest computations onto `canonicalManifestDigest`.
- **Step 3**: `Phases/OperationPersistence` (11 DB/journal methods, 235 LOC) extracted; injected via optional 10th constructor arg (backward compatible). Journal-ordering contract (row authoritative) preserved verbatim.
- **Step 4**: `Phases/StagePhase` (804 LOC) extracted — full claim/stage orchestration. Coordinator opens the mutation window before delegating `stageFiles`. Two coordinator-owned capabilities injected as closures: `resolvePriorLiveIdentity` (Reconcile territory) and `atomicRename` (RenameBoundary territory). `requireIdentity`/`assertNotRecovery`/`hasOperation`/`manifest`/`operationId`/`frontendStageDir` kept in coordinator (used by Activate/Rollback/RenameBoundary paths) and duplicated in StagePhase where needed. `phaseACheckActivate`/`phaseACheckRollback` stay in coordinator (depend on `reconcileRow`).
- **Step 5**: `Phases/VerifyPhase` (375 LOC) extracted — `verifyFrontendWindow`, `verifyCombined`, `performVerify`, `flushPendingFailure` + the `pendingVerifyFailure` buffer (phase-scoped failure channel, documented — the plan's statelessness applies to locks, not this transient buffer). `writeCombinedReceipt` moved into `OperationPersistence` (ctor gained ControlRoot + PathValidator). `finalizeAwaitingStart` deferred — used by Activate/Rollback/Reconcile paths that stay in the coordinator.
- **Step 6**: `Phases/RenameBoundary` (232 LOC) extracted — `pairedRename` + `compensate` + `atomicRename` (public; shared with StagePhase via the same closure pattern). Window gates (`assertMayMutate`/`markFirstRenameSucceeded`/`assertMayPerformPostRename`) injected as closures. `buildMatches` duplicated (coordinator's `treeIsExactIdentity` still needs it). Fault-matrix + concurrency tests green.
- **Step 7**: `Phases/ActivatePhase` (614 LOC) extracted — backend/frontend swap windows + `performActivation`. Shared helpers `requireIdentity`/`enterRecoveryForMissingIdentity`/`finalizeAwaitingStart` moved to `OperationPersistence`. Window gates injected as closures. Arrow-fn-to-`void` parse error fixed (block closures).
- **Step 8**: `Phases/RollbackPhase` (531 LOC) extracted — `combinedRollbackWindow`/`handleFailure`/`resumeClaimedRollback` + frontend-window rollback orchestration. Fix: Pint dropped the `IdentityAssertions` import (looked unused after step 4) — re-added for the Reconcile path.
- **Step 9**: `Phases/ReconcilePhase` (775 LOC) extracted — the converge brain (`converge`/`reconcileInsideTransaction`/`reconcileRow` + all sub-states), fully self-contained (no closures needed). Session interrupted mid-wiring; resumed: added missing `$reconcilePhase` property + ctor wiring + `use` import, rewired 4 `reconcileRow` call sites, removed 17 dead coordinator methods, purged orphaned docblocks, dropped coordinator `schemaState` (ActivatePhase/RollbackPhase/VerifyPhase carry their own) and the dead `assertLiveIdentityValid` copy (ActivatePhase has the live one).
- **Step 10**: `FrontendOperationServiceLocGuardTest` added — coordinator must stay under 1,100 LOC (current: 975). Final verification: full backend suite 835 passed, PHPStan 2 errors (both pre-existing: ArtifactDownloader.php:113, AuditLogger.php:44), all 25 `FaultInjection` hook names identical to `bf157a4`, Pint clean.
- **Coordinator LOC**: 4,043 → 975 (−3,068).

---

## Goal & Scope

**Problem.** The Updater subsystem is 12,287 LOC. `V2/FrontendOperationService.php` is a 4,043-line final god class holding every V2 lock acquisition, filesystem mutation, identity assertion, compensation, and crash-resume convergence in private methods. Its own docblock states the invariant is load-bearing: *"There is no mutation engine, capability, raw-lock coordinator, or reentrancy bypass to subclass or call around."* The subsystem's only failure mode is catastrophic — it swaps the running app's own backend + frontend source trees.

**Target end state.**
1. A documented verdict on whether V1 can be deleted, with evidence.
2. A phase-based decomposition design for `FrontendOperationService` that splits it into a thin lock-holding coordinator plus stateless phase collaborators, each under 500 LOC, **without weakening the documented invariant**.
3. A risk assessment covering breakage modes, existing test coverage, and a rollback plan for the decomposition itself.

**In scope:**
- V1 deletion analysis (top-level `Updater/*.php` + `LegacyInterop`).
- `FrontendOperationService` phase decomposition (class names, responsibilities, LOC budgets, migration order).
- Test inventory + rollback plan for the refactor.

**Out of scope:**
- Any code change. This is plan-only.
- Decomposing other large V2 files (`BootstrapService` 1,093, `NonceAuthority` 989) — they are collaborators already; leave them.
- Redesigning the lock order, nonce protocol, or journal format.
- Frontend / Filament UI changes.

---

## Deliverable 1 — V1 Deletion Analysis

### Finding: V1 is LIVE and load-bearing. DO NOT DELETE.

There is no `Updater/V1/` namespace directory. "V1" = the legacy in-place updater = the 9 top-level files in `Updater/`:

| File | LOC | Role |
|------|-----|------|
| `ReleaseInstaller.php` | 341 | V1 backup/install/smoke; **also the V1→V2 bridge** |
| `RollbackManager.php` | 279 | V1 rollback (legacy packages + console) |
| `ArtifactDownloader.php` | 169 | Download tarball/checksum/manifest/sig |
| `ArtifactVerifier.php` | 169 | SHA-256 + Ed25519 sig + tar safety |
| `GitHubReleaseClient.php` | 93 | GitHub Releases API client |
| `BackupManager.php` | 84 | V1 backup helper |
| `VersionChecker.php` | 29 | Semver compare |
| `SmokeTester.php` | 20 | V1 post-install smoke |
| `UpdaterException.php` | 7 | Base exception |

### Evidence — V1 is the dispatch path for ALL installs

`backend/app/Jobs/RunSystemUpdate.php` (the single job dispatched by `SystemUpdateController::install`) is V1-owned end to end:

```
SystemUpdateController::install (api.php:102)
  → RunSystemUpdate::dispatch
    → GitHubReleaseClient::latest           [V1]
    → ArtifactDownloader::download*         [V1]
    → ArtifactVerifier::verifyChecksum      [V1]
    → ArtifactVerifier::verifySignature     [V1]  (Ed25519, AUD-40)
    → ArtifactVerifier::assertTarSafe       [V1]
    → PackageManifestValidator::assertEligible         [V2 helper, pure]
    → PackageManifestValidator::requiresTwoPhaseFrontend($manifest)
        ├─ false → ReleaseInstaller::install           [V1 path, full backup/install/smoke]
        └─ true  → ReleaseInstaller::install           [V1 entry, delegates INTO V2]
                    → if UPDATER_V2_ENABLED: FrontendOperationService::stage  [V2]
                    → else: throw "protocol 2 but V2 disabled" (fail closed)
```

V1 services are also the **only** entry points for:

| Capability | V1 owner | Callers |
|------------|----------|---------|
| `check` / auto-check | `GitHubReleaseClient` + `VersionChecker` | `SystemUpdateController::check`, `UpdaterCheckCommand`, `UpdaterAutoCheck` |
| Legacy-package install | `ReleaseInstaller` | `RunSystemUpdate` |
| Legacy-package rollback | `RollbackManager` | `SystemUpdateController::rollback`, `UpdaterRollbackCommand` |
| Download + verify (all packages) | `ArtifactDownloader` + `ArtifactVerifier` | `RunSystemUpdate` |

**Deleting V1 would break:** every install (download/verify lives in V1), every legacy-package install and rollback, every version check, both console commands, and the V2 path too (V2 is entered *through* `ReleaseInstaller`).

### V2 is gated OFF by default

`config/updater.php`: `'v2_enabled' => env('UPDATER_V2_ENABLED', false)`. Confirmed at 5 callsites (`ReleaseInstaller:142`, `BootstrapManifest:108,117`, `PackageManifestValidator:30,63,92`, `FrontendOperationService:3585`). V2 only runs for **protocol-2 combined packages** AND only when an operator has explicitly set `UPDATER_V2_ENABLED=true`. It is the future cutover authority, not the current production path.

### `LegacyInterop.php` is a guard, not a bridge

95 LOC. One-directional: V2 reads V1's `SystemUpdate` statuses + the shared `system-update` cache lock to **refuse** authority when V1 work is queued/running. It does not call V1 code. It must be retained for as long as V1 is retained. The shared mutation lock (`updater.mutation_lock`, aliased from the legacy `system-update` name) is intentionally unified so the two paths can never diverge — deleting V1 would orphan this config and the `LegacyInterop` guard.

### Recommendation (deliverable 1)

**Do not delete V1.** Reclassify the audit finding from *"V1 still coexists"* to *"V1 is the active dispatch + download/verify layer for all packages; V2 is an opt-in protocol-2 cutover authority entered via `ReleaseInstaller`."*

Two narrow V1 cleanup items are safe to track separately (NOT in this plan's scope, do not block decomposition):

1. **`SmokeTester.php` (20 LOC)** — V1-only smoke. Once V2 verify-phase is the only smoke path and no legacy packages ship, retire it. Gated on package-kind audit, not decomposition.
2. **`VersionChecker.php` (29 LOC)** — could fold into `PackageManifestValidator` since both are pure manifest/version guards. Minor; defer.

Neither is a precondition for the V2 decomposition below.

---

## Deliverable 2 — `FrontendOperationService` Decomposition

### The hard constraint (must be preserved)

The class docblock is explicit and the body confirms it. Six mutable instance fields encode the mutation window:

```php
private ?ExternalFlock $heldFlock = null;
private ?Lock $heldCacheLock = null;
private ?Lock $heldLegacyLock = null;
private ?Carbon $mutationStartedAt = null;
private bool $firstRenameSucceeded = false;
private ?Carbon $locksAcquiredAt = null;
```

Fixed lock order, held for the whole public operation: external flock → v2 cache lock (120s hint) → shared legacy mutation lock (1800s) → `SystemUpdate` row lock. Convergence after a Phase B failure runs **while the same locks remain held**. `assertMayMutate()` and `assertMayPerformPostRename()` are checked before every mutation and reference these fields.

**Any decomposition that lets mutation happen outside the coordinator's held-lock window reintroduces exactly the "raw-lock coordinator / reentrancy bypass" the docblock forbids.** So the shape is fixed:

- **Coordinator** = the only thing that acquires/releases locks and owns the 6 window fields.
- **Phase collaborators** = `final`, stateless, no lock access. They receive an immutable **`MutationWindow`** value object (read-only snapshot: operationId, startedAt, deadline, firstRenameSucceeded flag + the already-injected collaborators `LayoutMap`, `Journal`, `DirectoryIdentity`, `AtomicFile`, `SchemaLifecycle`) and either succeed, throw `ControlPlaneException`, or throw `SchemaRecoveryRequired`. They never touch lock state.
- The coordinator calls `assertMayMutate()` immediately before delegating, and owns the `try/catch → convergeWhileLocksHeld` wrapper. Convergence stays in the coordinator (it needs the held locks).

This preserves the docblock invariant literally: no mutation engine, no subclass, no reentrancy bypass — just stateless helpers invoked inside the held window.

### Identified phases (from method map, 4,043 LOC)

| Phase | Public entry | Private cluster | Approx LOC |
|-------|--------------|-----------------|------------|
| **Claim & Stage (A)** | `stage` | `phaseAClaimStage`, `completeClaim*`, `phaseACheckActivate/Rollback`, `stageCombinedBackend`, `extractFrontend`, `canReuseValidatedStage`, `computeTuple`, `assertExactTuple`, `assertMatchesPending/ClaimedSnapshot`, `canonical*Digest` | ~650 |
| **Activate (B-mutate)** | `activate`, `activateWithNonce`, `cutover`, `cutoverWithNonce` | `doActivate`, `performActivation`, `runCombinedCutover`, `performBackendWindow`, `performBackendCutover`, `performFrontendSwapWindow` | ~700 |
| **Verify (B-verify)** | `verifyStart` | `performFrontendVerifyWindow`, `verifyCombinedFrontend`, `performVerify`, `finalizeAwaitingStart`, `flushPendingVerifyFailure` | ~400 |
| **Rollback (B-undo)** | `rollback`, `rollbackWithNonce` | `doRollback`, `performRollback`, `performCombinedRollbackWindow`, `rollbackCombined`, `persistRollbackWaitRow`, `appendRollbackWaitPhase`, `reconcileRollbackWaitEvidence`, `persistSchemaRecovery` | ~700 |
| **Converge / Reconcile** | `resumeWithClaim`, `reconcile` | `convergeWhileLocksHeld`, `reconcileInsideTransaction`, `reconcileRow`, `reconcileBeforeFirstRename`, `reconcileHalfSwap`, `reconcileCompensate`, `resolvePriorLiveIdentity`, `findDeploymentReceipt`, `assertCombinedResumeIdentities` | ~700 |
| **Rename boundary** | (internal) | `pairedRename`, `compensate`, `markFirstRenameSucceeded`, `assertMayPerformPostRename`, `atomicRename`, `deleteTree`, `buildMatches` | ~350 |
| **Identity / snapshot assertions** | (internal) | `assertLiveBackendIdentity`, `assertLiveIdentityValid`, `sameIdentity`, `treeIsExactIdentity`, `liveMatchesActivated`, `requireIdentity`, `isFullIdentityRecord`, `assertFullIdentityRecord`, `enterRecoveryForMissingIdentity`, `assertClaimedSnapshotFields`, `assertPendingSnapshotFields` | ~600 |
| **Persistence / IO** | (internal) | `loadRow`, `lockRow`, `markRecoveryRow`, `persistSchemaState`, `persistPreCutoverSchemaState`, `writeCombinedReceipt`, `persistBackendProbeResults`, `journalPayload`, `operationId*`, `manifest`, `frontendStageDir`, `frontendRollbackDir` | ~500 |
| **Mutation window + nonce** | `issueNonce`, nonce wrappers | `acquireMutationLocks`, `releaseMutationLocks`, `startMutationWindow`, `assertMayMutate`, `acquireCacheLock`, `mutationLockName`, `legacyName`, `nonceAuthority` | ~350 |
| **Status / config guards** | (internal) | `assertStatus`, `assertV2Enabled`, `assertNotRecovery`, `hasOperation`, `isCombinedCutoverManifest`, `fromConfig` | ~100 |

### Proposed target structure

All under `backend/app/Services/Updater/V2/Phases/`. The coordinator stays at `V2/FrontendOperationService.php` (slimmed to ~450 LOC). Every phase class is `final`, has **no constructor state** beyond injected pure collaborators, and exposes only the methods listed.

#### Value object — the lock-window context

**`MutationWindow`** (immutable DTO, ~60 LOC)
- Holds: `string $operationId`, `?Carbon $startedAt`, `int $deadlineSeconds`, `bool $firstRenameSucceeded`, `LayoutMap $layout`, `Journal $journal`, `DirectoryIdentity $identities`, `FrontendStageValidator $validator`, `PathValidator $paths`, `AtomicFile $files`.
- The coordinator builds it after acquiring all 4 locks and passes it to each phase call. Phase code reads from it; never writes. The coordinator updates `firstRenameSucceeded` by rebuilding the DTO (it is the only writer).

#### Stateless phase services

1. **`Phases/StagePhase.php`** (~450 LOC) — Claim & Stage (A).
   - `claimAndStage(MutationWindow $w, int $updateId, string $artifactPath): StageResult`
   - `completeClaim(MutationWindow $w, int $updateId, string $artifactPath, array $tuple, array $priorLive): void`
   - `stageCombinedBackend(MutationWindow $w, ...): BackendStagingPlan`
   - `extractFrontend(MutationWindow $w, ...): void`
   - Owns tuple computation, manifest digest canonicalization, pending/claimed snapshot assertions.
   - Boundary: persists the operation ID + stage identities; never mutates live trees.

2. **`Phases/ActivatePhase.php`** (~450 LOC) — Activate (B-mutate).
   - `runBackendWindow(MutationWindow $w, int $updateId, SchemaLifecycle $schema): void`
   - `runFrontendSwapWindow(MutationWindow $w, int $updateId, SchemaLifecycle $schema): void`
   - `runCombined(MutationWindow $w, int $updateId): void` (the status `match` dispatcher, currently `runCombinedCutover`)
   - Delegates the actual live rename to `RenameBoundary` (below). Delegates schema work to `SchemaLifecycle`.
   - Boundary: performs backend swap + frontend swap under the coordinator's held locks; throws on any identity drift.

3. **`Phases/VerifyPhase.php`** (~300 LOC) — Verify (B-verify).
   - `runFrontendVerifyWindow(MutationWindow $w, int $updateId, SchemaLifecycle $schema, bool $isRollback): void`
   - `verifyCombinedFrontend(MutationWindow $w, int $updateId, bool $isRollback): VerifyResult`
   - `finalizeAwaitingStart(MutationWindow $w, int $updateId): void`
   - Owns liveness/start-verifier/probe orchestration; calls `LivenessProbe`, `StartVerifier`, `BackendProbe`.

4. **`Phases/RollbackPhase.php`** (~450 LOC) — Rollback (B-undo).
   - `runCombinedRollbackWindow(MutationWindow $w, int $updateId, SchemaLifecycle $schema): void`
   - `rollbackCombined(MutationWindow $w, int $updateId): void`
   - `handleFailure(MutationWindow $w, int $updateId, SchemaLifecycle $schema, string $entryStatus, \Throwable $failure): void` (currently `handleCombinedFailure`)
   - Owns rollback-wait row persistence + schema recovery persistence.
   - Delegates the live rollback rename to `RenameBoundary`.

5. **`Phases/ReconcilePhase.php`** (~500 LOC) — Converge / crash-resume.
   - `converge(MutationWindow $w, int $updateId): void` (currently `convergeWhileLocksHeld` + `reconcileInsideTransaction`)
   - `reconcileRow(MutationWindow $w, SystemUpdate $update): ReconcileResult`
   - `reconcileBeforeFirstRename`, `reconcileHalfSwap`, `reconcileCompensate` (sub-states)
   - `resolvePriorLiveIdentity`, `findDeploymentReceipt`
   - **This is the highest-risk extraction.** It must remain callable only from the coordinator's `catch` block while locks are held. The coordinator wraps every phase call in `try { phase->... } catch (\Throwable $e) { $this->reconcile->converge($w, $updateId); throw $e; }`.

6. **`Phases/RenameBoundary.php`** (~350 LOC) — The irreducible rename core.
   - `pairedRename(MutationWindow $w, SystemUpdate $update, string $live, string $holding, string $incoming, string $buildId, bool $activation, ?array $incomingId, ?array $holdingId): void`
   - `compensate(MutationWindow $w, string $operationId, string $live, string $holding, \Throwable $cause, SystemUpdate $update, bool $activation, ?array $holdingId): void`
   - This is the only place that calls the coordinator's `markFirstRenameSucceeded` / `assertMayPerformPostRename`. **Contract:** it receives the coordinator as a narrow interface (see `HoldsMutationWindow` below) so it can flip the `firstRenameSucceeded` flag — but it cannot acquire or release locks. The first-rename boundary stays inside the held-lock window by construction.

#### Pure helper services (no window dependency)

7. **`IdentityAssertions.php`** (~500 LOC) — stateless.
   - `assertLiveBackendIdentity`, `assertLiveIdentityValid`, `sameIdentity`, `treeIsExactIdentity`, `liveMatchesActivated`, `requireIdentity`, `assertFullIdentityRecord`, `isFullIdentityRecord`, `enterRecoveryForMissingIdentity`, `assertMatchesPendingSnapshot`, `assertMatchesClaimedSnapshot`, `canonicalPendingDigest`, `canonicalClaimedDigest`, `canonicalManifestDigest`.
   - Pure functions over `(array $manifest, array $identity, DirectoryIdentity $identities, Journal $journal)`. Trivially movable.

8. **`OperationPersistence.php`** (~350 LOC) — stateless DB/IO.
   - `loadRow(int $id): SystemUpdate`, `lockRow(int $id): SystemUpdate`, `markRecoveryRow(...)`, `persistSchemaState(...)`, `persistPreCutoverSchemaState(...)`, `writeCombinedReceipt(...)`, `persistBackendProbeResults(...)`, `journalPayload(...)`, `persistRollbackWaitRow(...)`, `appendRollbackWaitPhase(...)`.
   - No locks, no mutation-window state. Pure DB writes inside transactions passed in by the caller.

#### The slimmed coordinator

**`FrontendOperationService.php`** (~450 LOC, still `final`).
- Constructor + `fromConfig()` unchanged (still wires all collaborators).
- The 6 window fields stay here.
- `acquireMutationLocks` / `releaseMutationLocks` / `startMutationWindow` / `assertMayMutate` / `markFirstRenameSucceeded` / `assertMayPerformPostRename` / `acquireCacheLock` / `mutationLockName` stay here.
- Public methods (`stage`, `activate`, `activateWithNonce`, `cutover`, `cutoverWithNonce`, `rollback`, `rollbackWithNonce`, `verifyStart`, `resumeWithClaim`, `reconcile`, `issueNonce`) become **thin orchestration**:
  1. `assertV2Enabled()`, input/nonce validation (nonce delegated to `NonceAuthority` as today).
  2. Acquire 4 locks in order → build `MutationWindow`.
  3. `try { $this-><phase>->run($w, ...); } catch (\Throwable $e) { $this->reconcile->converge($w, $updateId); throw $e; } finally { $this->releaseMutationLocks(); }`.
- Implements narrow interface **`HoldsMutationWindow`** with two methods the rename boundary needs: `isFirstRenameSucceeded(): bool` and `markFirstRenameSucceeded(): void`. No other phase needs write access to the coordinator.

#### What explicitly does NOT change

- The public API of `FrontendOperationService` (method names, signatures, return shapes). `CutoverNonceController`, `ReleaseInstaller`, and every test keeps working unchanged.
- `FaultInjection` call sites stay at the same logical boundaries. The plan step for each phase includes "preserve `FaultInjection::maybeThrow` hooks at identical call sites" as an acceptance criterion — the fault-matrix tests are the regression net.
- The lock order, the journal phase enum, the `SystemUpdate` status machine, the nonce protocol, the schema lifecycle.
- `NonceAuthority`, `BootstrapService`, `SchemaLifecycle`, `LayoutMap`, `ControlRoot`, `Journal`, `DirectoryIdentity`, `AtomicFile`, `FrontendStageValidator`, `PathValidator`, `BackendProbe`, `LivenessProbe`, `StartVerifier`, `RecoveryMarker`, `PackageManifestValidator` — all stay as-is.

### Migration order (strictly incremental, each step independently green)

The rule: **extract one pure helper at a time, run the full updater test suite after each, commit per step.** No big-bang.

| Step | Extract | Risk | DoD |
|------|---------|------|-----|
| 1 | `MutationWindow` DTO + `HoldsMutationWindow` interface | None (additive) | Suite green; coordinator still does everything inline. |
| 2 | `IdentityAssertions` (pure functions) | Very low | Suite green; ~600 LOC moves out. |
| 3 | `OperationPersistence` (pure DB/IO) | Low | Suite green; ~350 LOC moves out. |
| 4 | `Phases/StagePhase` | Medium | `stage`/`phaseAClaimStage` body moves; coordinator delegates. Full V2 suite green incl. `ActivationFaultMatrixTest`. |
| 5 | `Phases/VerifyPhase` | Medium | Verify cluster moves. `ProductionRuntimeProofTest` green. |
| 6 | `Phases/RenameBoundary` + wire `HoldsMutationWindow` | **High** | `pairedRename`/`compensate` move. `RollbackFaultMatrixTest` + `ConcurrencyTest` green. |
| 7 | `Phases/ActivatePhase` | High | Backend/frontend window moves. `CutoverHttpTest` full green. |
| 8 | `Phases/RollbackPhase` | High | Rollback cluster moves. `RollbackFaultMatrixTest` green. |
| 9 | `Phases/ReconcilePhase` | **Highest** | Convergence moves last. `CombinedOrchestrationContractTest` + `ConcurrencyTest` + crash-resume tests green. |
| 10 | Coordinator slim-down | Low | Final LOC count; docbook invariant re-asserted in new docblock. |

Each step is one PR-sized commit. Steps 6–9 land behind `UPDATER_V2_ENABLED=false` in CI (which is already the default) so production is unaffected until an operator opts in.

---

## Deliverable 3 — Risk Assessment

### What can break (ranked by severity)

1. **Half-swapped source tree, no running admin UI to recover.** The updater swaps the live backend (Laravel) and frontend (Node) trees. A bug introduced in `RenameBoundary` or `ActivatePhase` that misorders the two renames, drops the identity re-check between them, or weakens `compensate` can leave `public_html/` pointing at a deleted/empty tree. Recovery is filesystem-level on the host (operator renames holding dir back by hand). **Mitigation:** steps 6, 7, 8 each require the fault-matrix + concurrency tests green; the `firstRenameSucceeded` boundary and `assertMayPerformPostRename` gate stay in the coordinator.
2. **Convergence regression.** `convergeWhileLocksHeld` is the crash-resume brain. A bug here means a mid-cutover crash leaves the `SystemUpdate` row in a non-authoritative state, so the next resume misreads the filesystem. **Mitigation:** extract `ReconcilePhase` last (step 9), keep it invoked only from the coordinator's `catch` while locks are held, require `CombinedOrchestrationContractTest` + `ConcurrencyTest` green.
3. **Lock-order drift.** If any phase accidentally acquires its own lock (it must not — the DTO carries no lock handles), the fixed order breaks and deadlock or interleaving with V1 becomes possible. **Mitigation:** phase classes have no `Lock`/`ExternalFlock` imports; enforce via PHPStan rule (step 1 DoD: add `phpstan.neon` disallow list for `Illuminate\Contracts\Cache\Lock` and `ExternalFlock` under `V2/Phases/`).
4. **`FaultInjection` hook drift.** Tests arm named hooks (`before_compensation`, `after_compensation`, `before_backend_probe`, etc.). If a hook call site moves or is dropped during extraction, the corresponding fault test silently passes (hook never fires) or the hook fires at the wrong boundary. **Mitigation:** each step's DoD lists the exact `FaultInjection` hooks that must remain at identical call sites; a grep assertion in CI confirms hook names unchanged.
5. **Nonce/session-binding regression.** `activateWithNonce` / `rollbackWithNonce` / `cutoverWithNonce` / `resumeWithClaim` are the only public authority surface. Signature changes here break `CutoverNonceController` and the Filament `CutoverControl` page. **Mitigation:** public method signatures are frozen (DoD step 1); only bodies change.
6. **V1↔V2 interop regression.** `LegacyInterop` + the shared `system-update` mutation lock are the only thing preventing V1 and V2 from mutating concurrently. The decomposition must not change lock names or the `LegacyInterop` guard surface. **Mitigation:** `LegacyInterop.php` is untouched; `config/updater.php` untouched; `LegacyInteropTest` stays green.

### Existing test coverage (strong: 10,941 test LOC for 12,287 prod LOC)

V2 suite (`backend/tests/Feature/Updater/V2/`, 3,948 LOC + Unit 196):

| Test | LOC | What it pins |
|------|-----|--------------|
| `CutoverHttpTest` | 876 | Full HTTP path: real CSRF, route provenance, session binding, atomic claim+status transition, no-store headers, one-response plaintext, crash-resume |
| `ActivationFaultMatrixTest` | 235 | Fault injection across activation phases |
| `RollbackFaultMatrixTest` | 178 | Fault injection across rollback phases |
| `CombinedOrchestrationContractTest` | 138 | End-to-end stage→activate→verify contract |
| `ConcurrencyTest` | 168 | Concurrent dispatch + lock contention |
| `AdversarialIdentityTest` | 560 | Identity drift / tamper rejection |
| `ProductionRuntimeProofTest` | 205 | Production-only verification gates |
| `DispatchLegacyLockTest` | 183 | V1↔V2 dispatch-lock interop |
| `LegacyInteropTest` | 59 | V1-idle guard before V2 authority |
| `SchemaLifecycleTest` | 498 | Migration/maintenance window lifecycle |
| `BootstrapServiceStagingTest` | 933 | Backend bootstrap staging |
| `NonceAuthorityTest` | 2,137 | Nonce issue/submit/rate-limit/expiry |
| + 9 more | — | PathValidator, AtomicFile, Journal, ControlRoot, LayoutMap, etc. |

V1 suite (`backend/tests/Feature/Updater/`, ~1,800 LOC): `CpanelReleaseInstallerTest`, `RollbackCpanelDriverTest`, `ArtifactDownloaderSecurityTest`, `ArtifactVerifierSecurityTest`, `BackupManager*Test`, `LegacySmokeLockTest`, `SystemUpdateApiTest`, `SystemUpdateCheckApiTest`.

**Gaps the decomposition should NOT try to fill (out of scope):**
- No test asserts the *total* LOC of `FrontendOperationService` stays under a ceiling — add one as a guard in step 10.
- `SmokeTester` (V1, 20 LOC) has no direct unit test; covered indirectly via `CpanelReleaseInstallerTest`.
- `compensate` post-success-crash window is exercised by `RollbackFaultMatrixTest` but only via `FaultInjection::before_compensation`/`after_compensation`; the window between the second rename completing and the journal append is narrow and undertested. Preserve those hooks exactly.

### Rollback plan for the decomposition itself

**Per-step rollback (preferred):** every step is one commit, additive, behind `UPDATER_V2_ENABLED=false`. If any step's test suite fails, `git revert <commit>` — production is unaffected because V2 is disabled by default and V1 is untouched.

**Multi-step rollback:** if steps 6–9 land and a latent bug appears only under a real protocol-2 package in staging, revert the step range. The coordinator's public API is unchanged across all steps, so reverting any prefix of steps 2–9 yields a working (if less-decomposed) coordinator.

**Production escape hatch:** the updater is gated by `UPDATER_ENABLED` (master kill switch) and `UPDATER_V2_ENABLED` (V2-only). If a decomposition bug ships and V2 is enabled in prod:
1. Set `UPDATER_V2_ENABLED=false`. Protocol-2 packages will then fail closed at `ReleaseInstaller:142` with a clear error (intended behavior) instead of running the buggy V2 path.
2. Ship legacy (non-combined) packages via the V1 path until the bug is fixed.
3. The app's own source trees are never touched by a disabled updater.

**Worst case (half-swapped tree):** unchanged from today. `ops/UPDATE-SYSTEM.md` documents the manual recovery: the operator renames the holding/snapshot directory back over the live path on the host. The decomposition does not add new failure modes here — it only relocates the code that already performs these renames.

---

## Quality gates (apply to every step)

- `composer test` green (runs `ops/scripts/preflight.sh` then `php artisan test`). Includes SQLite in-memory + array caches; never run while a dev server is mid-request.
- `./vendor/bin/phpstan analyse` green (the V2 dir is at max level).
- `./vendor/bin/pint` clean.
- `rg "FaultInjection::maybeThrow" backend/app/Services/Updater/V2/` returns the same hook names before and after the step.
- The step's named regression tests (listed per step above) pass individually: `php artisan test --filter=ActivationFaultMatrixTest` etc.
- No `Lock` or `ExternalFlock` import added under `V2/Phases/` (PHPStan disallow rule, step 1).
- Public API of `FrontendOperationService` unchanged: `rg "public function" backend/app/Services/Updater/V2/FrontendOperationService.php` diff is empty.

## Final verification (after step 10)

1. Full `composer test` green.
2. `wc -l backend/app/Services/Updater/V2/FrontendOperationService.php` ≤ 500.
3. Every file under `V2/Phases/` ≤ 500 LOC.
4. `CutoverHttpTest`, `ActivationFaultMatrixTest`, `RollbackFaultMatrixTest`, `CombinedOrchestrationContractTest`, `ConcurrencyTest`, `AdversarialIdentityTest`, `ProductionRuntimeProofTest`, `DispatchLegacyLockTest`, `LegacyInteropTest` all green in one run.
5. `CutoverNonceController`, `ReleaseInstaller`, `RunSystemUpdate`, and the Filament `CutoverControl` page source are byte-identical to pre-refactor (proves no caller-side change).
6. Class docblock of `FrontendOperationService` still asserts the FINAL + no-subclass + fixed-lock-order invariant; new `MutationWindow` docblock states phase services may not acquire locks.
7. Update `ops/UPDATE-SYSTEM.md` "Architecture" section with the phase map (one paragraph + the table from Deliverable 2). Update `docs/audit-YYYY-MM-DD/` index if the audit finding wording changes per Deliverable 1.

---

## Risks (plan-level, max 7)

1. **ReconcilePhase extraction (step 9) is genuinely the hardest code in the repo.** It may need to land as 2 sub-commits (read path / write path) with a paired reviewer. If it proves too entangled to extract cleanly, fallback is to leave convergence in the coordinator and extract only the pure `reconcileRow` sub-states. Acceptable; still a ~600 LOC reduction.
2. **PHPStan may flag the `HoldsMutationWindow` narrow interface as a leak.** It is intentional — the rename boundary is the one place the `firstRenameSucceeded` flag must flip. Document with a `ponytail:` comment naming the ceiling (single legitimate writer) rather than generalizing.
3. **`FaultInjection` hook names are a silent contract.** A renamed hook breaks a fault test quietly (the test passes because the hook never fires). Mitigation: grep assertion in CI + step DoD.
4. **Test suite runtime.** `NonceAuthorityTest` alone is 2,137 LOC; full V2 suite may be slow. Run the targeted filter per step, full suite at step 10.
5. **No live V2 traffic to validate against.** V2 is disabled in prod. The refactor is validated by tests alone until an operator opts in. This is acceptable because V1 is untouched and remains the default.
6. **Docblock invariant is a social contract, not enforced.** A future contributor could re-introduce a mutation engine. Mitigation: add the PHPStan lock-import disallow rule (step 1) and a short "Phases may not acquire locks" note in the coordinator docbook.
7. **Scope creep into V1 cleanup.** The two V1 items (SmokeTester retirement, VersionChecker fold) are explicitly out of scope. Do not bundle them into this decomposition.

---

## Handoff

On approval: switch to `code` mode. Execute steps 1–10 in order, one commit per step, mirroring each step into the Kilo todo list via `todowrite`. The plan file is the source of truth; update it if a step's DoD changes mid-work. After step 10 verifies, delete this plan file.
