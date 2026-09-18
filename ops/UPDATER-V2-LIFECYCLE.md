# Updater V2 — Lifecycle & Recovery Runbook

**Audience:** operators (`admin_it`) and maintainers of the self-updater.
**Companion to:** [UPDATE-SYSTEM.md](UPDATE-SYSTEM.md) (install mechanics, cPanel env, recovery runner).
**Authority:** this document is derived from code and must match it. Source of truth:

- Statuses — `packages/updater/src/V2/LifecycleStatus.php`
- Journal phases — `packages/updater/src/V2/JournalPhase.php`
- Orchestration — `packages/updater/src/V2/FrontendOperationService.php`
- Rename core — `packages/updater/src/V2/Phases/RenameBoundary.php`
- Reconciliation / recovery — `packages/updater/src/V2/Phases/ReconcilePhase.php`, `RecoveryMarker.php`
- Human gate — `packages/updater/src/V2/NonceAuthority.php`

Per [ADR-005](../docs/adr-005-updater-v2-activation.md), V2 is the only supported install path.

> If you change a status, journal phase, or transition in code, update this file in the same change.

---

## 1. Mental model

A V2 update is a two-phase commit that swaps whole directory trees on one node:

1. **Download & verify** the release artifact (checksum → Ed25519 signature → tar-safety → manifest-authenticity). See UPDATE-SYSTEM.md.
2. **Stage** the new frontend tree beside the live tree (no live mutation yet).
3. **Cutover** — an `admin_it` operator confirms a one-time nonce; the updater performs a **paired rename** under a short mutation window:
   - `live → holding` (first rename)
   - `incoming → live` (second rename)
   If the second rename fails, it **compensates** (`holding → live`). If compensation also fails, the operation enters durable **recovery**.

Every step writes an append-only **journal** keyed by `operation_id` (outside the live tree, so it survives the renames and a Node stop/start). Recovery reconstructs state from the row + journal + on-disk directory identities.

### Mutation window invariants (why cutover is safe)

- **Fixed lock order**, held for the whole operation: external flock → v2 cache lock (120s lease) → shared mutation lock → per-row DB transaction.
- **45-second deadline** (`assertMayMutate`): the first rename must start inside the window, or the operation aborts *without* touching the live tree.
- **After the first rename** (`firstRenameSucceeded`): only *finish* or *compensate* may proceed — no generic mutation. The holder must resolve the half-swap before releasing the flock.

---

## 2. State diagram

```mermaid
stateDiagram-v2
    [*] --> queued
    queued --> downloading
    downloading --> verifying
    verifying --> claimed : Phase-A claim (durable)
    claimed --> staging_frontend
    staging_frontend --> staging_backend
    staging_backend --> awaiting_cutover_nonce

    awaiting_cutover_nonce --> activating_backend : operator submits cutover nonce
    activating_backend --> awaiting_frontend_stop
    awaiting_frontend_stop --> activating_frontend : operator stops Node
    activating_frontend --> awaiting_node_restart : paired rename done
    awaiting_node_restart --> awaiting_frontend_start : operator restarts Node
    awaiting_frontend_start --> smoke_testing
    smoke_testing --> completed

    %% rollback path
    awaiting_frontend_stop --> awaiting_rollback_stop : operator chooses rollback
    awaiting_rollback_stop --> rolling_back_frontend : operator stops Node
    rolling_back_frontend --> awaiting_rollback_start
    awaiting_rollback_start --> rollback_smoke_testing
    rollback_smoke_testing --> rolled_back

    %% failure sinks
    activating_frontend --> cutover_recovery_required : rename/compensation unresolved
    rolling_back_frontend --> cutover_recovery_required : rename/compensation unresolved
    downloading --> failed : verify/download error (pre-claim)
    verifying --> failed : signature/tar/manifest error (pre-claim)

    completed --> [*]
    rolled_back --> [*]
    failed --> [*]
    cutover_recovery_required --> [*] : manual recovery, then reconcile
```

The diagram is the happy path plus the sinks; a crash at any point does not add new *statuses* — it lands on an existing one that reconciliation can resume (see §5).

---

## 3. Statuses and partitions

The `SystemUpdate.status` column carries the lifecycle. Statuses fall into four overlapping partitions (`LifecycleStatus`):

| Partition | Members | Meaning |
|-----------|---------|---------|
| **awaitingOperator** | `awaiting_cutover_nonce`, `awaiting_node_restart`, `awaiting_frontend_stop`, `awaiting_frontend_start`, `awaiting_rollback_stop`, `awaiting_rollback_start` | A human/cPanel action is pending. **No locks are held** while awaiting. |
| **postClaimResumable** | every non-terminal status from `claim_pending_identity`/`claimed` onward, **plus** `cutover_recovery_required` | A durable claim exists; `RunSystemUpdate` must never overwrite these with `failed`. |
| **terminal** | `completed`, `rolled_back`, `failed`, `cutover_recovery_required` | No automatic resume. `failed` is pre-claim only. |
| (pre-claim) | `queued`, `downloading`, `verifying` | No durable operation yet; a failure here is a plain `failed`. |

**Key rule:** once the durable Phase-A claim is committed (`claimed`), a failure can no longer become `failed` — it becomes a resumable status or `cutover_recovery_required`, so the operator always has a path forward.

---

## 4. Operator gates

Cutover actions require a one-time **nonce** issued and consumed through the Filament UI (`NonceAuthority`). Artisan/queue/API cannot issue or submit nonces. Each nonce is bound to operator, session (HMAC), `operation_id`, version, build id, and (for cutover) backend checksum, with a 300s expiry and rate limits.

| Operator action | Nonce action | Allowed only from status | Leads to |
|-----------------|--------------|--------------------------|----------|
| Begin cutover | `cutover` | `awaiting_cutover_nonce` | `activating_backend` |
| Activate frontend | `activate` | `awaiting_frontend_stop` | `activating_frontend` |
| Roll back frontend | `rollback` | `awaiting_rollback_stop` | `rolling_back_frontend` |
| Resume a claimed op | (same phrase) | any resumable status | continues the claimed action |

Between gates the operator physically stops/starts the Node app (cPanel UI). The `awaiting_node_restart` / `awaiting_frontend_start` / `awaiting_frontend_stop` states exist precisely to hold the operation while that happens, with no locks held.

### `runCombinedCutover` resume map

On resume, the entry status selects which phase window runs (`FrontendOperationService::runCombinedCutover`):

| Entry status | Phase window |
|--------------|--------------|
| `activating_backend` | backend window |
| `awaiting_frontend_stop`, `activating_frontend` | frontend swap window |
| `awaiting_node_restart`, `awaiting_frontend_start`, `smoke_testing` | verify (activate) |
| `awaiting_rollback_stop`, `rolling_back_frontend` | combined rollback window |
| `awaiting_rollback_start`, `rollback_smoke_testing` | verify (rollback) |
| anything else | refused — `ControlPlaneException` |

---

## 5. Journal phases and the point of no return

The journal (`JournalPhase`) records durable evidence before/after each rename. The **first rename** is the point of no return; these phases mean it has happened and the holder must finish or compensate:

`live_moved_to_snapshot`, `before_stage_to_live`, `stage_moved_to_live`, `live_moved_to_rollback`, `before_rollback_to_live`, `rollback_moved_to_live` (`JournalPhase::afterFirstRename()`).

Reconciliation reads the journal for an `operation_id` and classifies the on-disk topology (which trees exist, and whether their recorded identities match) to decide: resume-forward, compensate, or — when it cannot prove a safe action — **recovery**.

---

## 6. Recovery runbook

### 6.1 What "recovery" means

`cutover_recovery_required` is a **durable, fail-closed** state. It is entered whenever reconciliation cannot prove a safe next action. Entering it always does three things atomically-enough to survive a crash:

1. Sets `SystemUpdate.status = cutover_recovery_required` (with an `error` = `reason: detail`).
2. Appends a `recovery_required` journal phase.
3. Writes an **external recovery marker** (`RecoveryMarker::markRequired`) under the control root, keyed by `operation_id`, carrying the reason. This marker survives renames and Node restarts.

While a recovery marker is set (or the status is `cutover_recovery_required`), **every phase refuses ordinary retry** (`assertNotRecovery` in Stage/Activate/Rollback/Verify/Nonce). Only `reconcile()` may re-examine the operation.

### 6.2 Recovery reasons (what actually happened)

| Reason (in `error` / marker) | What it means | Live-site state |
|------------------------------|---------------|-----------------|
| `ambiguous_pre_first_rename` | Crash before the first rename; live present but identity can't be classified | Live tree intact (old version) |
| `ambiguous_half_swap` | Crashed between the two renames; can't determine finish-vs-compensate | Live may be at holding or incoming — **inspect** |
| `compensated_live_identity_mismatch` | Compensation ran but restored live doesn't match the recorded pre-rename identity | Live restored but unverified |
| `post_activation_identity_mismatch` | Second rename completed but live ≠ recorded incoming identity | New tree live but unverified |
| `post_rollback_identity_mismatch` | Rollback completed but live ≠ recorded prior-live identity | Rolled-back tree live but unverified |
| `already_finished_identity_mismatch` | Op looked finished but live identity mismatches | Inspect live identity |
| `compensation_failed` | Second rename failed **and** the compensating rename also failed | **Live may be missing/at holding — highest severity** |
| `convergence_failed` / rollback `handleFailure` | Post-failure convergence itself threw | Mid-mutation; inspect |

### 6.3 Operator procedure

1. **Stop.** Do not re-run install/activate/rollback — they will be refused and add noise. Put the site in maintenance if it is not already.
2. **Read the marker.** In the control root (`UPDATER_CONTROL_ROOT`), open `recovery/<operation_id>.json`; note `context.reason`. Cross-reference the table above and the `SystemUpdate` row's `error`.
3. **Inspect the trees.** Compare the live frontend directory's `BUILD_ID` (and the identity marker `.updater-v2-identity.json`) against the staged/holding/snapshot trees under the release root. Determine which tree is currently `live` and whether it is a complete, correct version.
4. **Restore the correct tree** using the cPanel File Manager (or the recovery runner in UPDATE-SYSTEM.md §"Recovery Runner"):
   - If the *old* version should be live (safe default): move the snapshot/holding tree back to `live`.
   - If the *new* version is fully in place and verified: leave it.
   - For `compensation_failed`: locate the holding tree (it holds the pre-rename live) and restore it to the live path.
5. **Re-verify** the site loads (homepage + a static asset) with Node restarted.
6. **Reconcile.** From the Filament cutover page, run **reconcile** for this update. `reconcile()` re-reads row + journal + on-disk identities and, if the topology is now coherent, transitions the row out of recovery. It never mutates the live tree.
7. **Clear the marker** once reconciliation confirms a coherent state (`RecoveryMarker::clear` → `recovered`), so future operations are not blocked.
8. If reconciliation still returns `recovery_required`, the on-disk state is not yet coherent — return to step 3.

### 6.4 What NOT to do

- **Do not** `rm -rf` any tree under the control/release root without confirming which is live — the holding/snapshot trees may be the only intact copy of a version.
- **Do not** hand-edit the `SystemUpdate.status` in the database to escape recovery; `assertNotRecovery` also checks the external marker, so a coherent on-disk state + `reconcile()` is the only clean exit.
- **Do not** delete the journal or recovery marker for the operation until it is fully resolved — they are the reconstruction inputs.

---

## 7. `failed` vs `cutover_recovery_required`

- **`failed`** only occurs **before** the durable claim (download/verify errors). Nothing was staged or mutated; re-running a fresh update is safe.
- **`cutover_recovery_required`** occurs **after** the claim, during or after staging/cutover. The live tree may have been touched; follow §6 before anything else.
