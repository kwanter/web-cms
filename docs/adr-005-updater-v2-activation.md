# ADR-005: Updater V2 Activation and Legacy Retirement

**Date:** 2026-09-18
**Status:** Accepted — Option A selected (commit to V2, retire legacy, fix production config).
**Supersedes operative parts of:** the "V2 is the only supported path" claim in `config/updater.php` comments, which was true in code defaults but contradicted by deployed `.env`.
**Related:** ADR-001 (updater scope → extracted to `packages/updater`), architecture remediation plan `plan-architecture-remediation-2026-09-18.md` (TICKET-02, 04, 05, 10, 11, 12).

## Context

The 2026-09-18 architecture audit (TICKET-02 decision gate) found a contradiction between the updater's code defaults and its deployed configuration:

| Setting | `config/updater.php` default | `backend/.env.production` (deployed) |
|---------|------------------------------|--------------------------------------|
| `enabled` | `false` | **`true`** |
| `v2_enabled` | `true` ("only supported path") | **`false`** |
| `legacy_enabled` | `false` (retired) | unset → `false` |
| `release_signing_public_key` | required when enabled | **empty** |
| `v2.nonce.session_hmac_key` | required for nonce auth | **empty** |

**Consequence:** production had the updater `enabled=true` but **both install paths disabled and no signing key**. Any real install attempt would fail closed twice — at `ArtifactVerifier` (enabled + empty key ⇒ refuse checksum-only) and at `ReleaseInstaller` ("Legacy in-place installation is retired"). The updater was effectively non-functional.

Two adjacent findings from the same investigation:
1. **Leaked secret:** `backend/.env.production` (untracked, gitignored — confirmed absent from git history) contained a live GitHub PAT. Flagged for rotation; out of scope for this ADR but tracked as a P0 incident.
2. Per ADR-001, the updater already lives in `packages/updater` and the legacy in-place path was declared retired in code but never removed.

## Decision

**Option A — Commit to V2 as the single supported install path; retire legacy; correct the production configuration so V2 actually works.**

Rationale: the code has already invested in V2 as the sole path (ADR-001, the `legacy_enabled=false` default, the "V2 is the only supported deployment path" comment). The deployed config simply never caught up and the required secrets were never provisioned. Committing to V2 removes the contradiction, deletes dormant legacy code (reducing the reasoning surface per the audit), and makes the one path we keep actually operational.

We explicitly did **not** choose:
- **Option B (retire V2, keep legacy):** legacy is already declared retired and depends on shell capabilities the cPanel host lacks (ADR-001).
- **Option C (leave updater alone / disable):** defers the contradiction rather than resolving it.

## Consequences

### Required configuration changes (production)
- Set `UPDATER_V2_ENABLED=true` in `backend/.env.production` (and `.env.example`/templates).
- Provision `UPDATER_RELEASE_SIGNING_PUBLIC_KEY` (Ed25519, base64) — mandatory while `UPDATER_ENABLED=true`.
- Provision `UPDATER_V2_NONCE_SESSION_HMAC_KEY` (32 random bytes hex) — no APP_KEY fallback exists.
- Confirm `UPDATER_V2_NONCE_CACHE_STORE=database` (already set).
- Provision the V2 control-plane values the cutover path needs (`UPDATER_CONTROL_ROOT`, `UPDATER_V2_RELEASE_ROOT`, `UPDATER_V2_NODE_UID`/`GID`, liveness/backend-probe URLs, homepage content marker) per `ops/UPDATE-SYSTEM.md`.
- Rotate the leaked GitHub PAT and store the replacement.

### Code changes (re-scoped tickets)
- **TICKET-11** — delete the legacy in-place install path (`ReleaseInstaller::installForCpanel`/`installForVps`, `legacy_enabled` gating, legacy-only config keys) once V2 config is validated in a staging drill.
- **TICKET-12** — collapse the updater config surface after legacy removal; add a boot/CLI `updater:doctor` validation that fails loudly when `enabled=true` but signing/nonce keys are missing or no path is active (this exact production state must become un-deployable).
- **TICKET-04** — sign the manifest (still required under V2).
- **TICKET-05** — reworked: the legacy `migrate --force` concern is mooted by legacy removal, but the V2 backend window's schema handling (`SchemaLifecycle`) must be verified to have equivalent pre-migration safety.
- **TICKET-10** — publish the V2 lifecycle state diagram + recovery runbook (now that V2 is the committed path).

### Guardrail
The audit's core lesson applies: `enabled=true` with no working path and no keys must be impossible to deploy. TICKET-12's `updater:doctor` check is the mechanism.

## Follow-up

- ~~Staging drill (per `ops/UPDATE-SYSTEM.md` Appendix A) to validate a full V2 cutover before deleting legacy (TICKET-11).~~ **Superseded by the 2026-09-18 decision below.**
- Track the PAT rotation to completion.

## Amendment (2026-09-18): legacy removed ahead of the drill (TICKET-11)

The original plan gated legacy deletion on the staging drill. The operator
elected to **remove the legacy path now** (before the drill) rather than carry
two paths any longer. This is recorded as a deliberate, accepted tradeoff:

- **What was removed:** the entire legacy in-place install path
  (`ReleaseInstaller::installForCpanel`/`installForVps` + helpers),
  `RollbackManager`, `BackupManager`, `SmokeTester`, the `updater:rollback`
  artisan command, the `POST /v1/admin/system-updates/rollback` API route +
  `SystemUpdateController::rollback`, and the `legacy_enabled` config/gate.
- **Accepted risk:** until the V2 cutover is exercised on real cPanel staging,
  there is no in-app fallback install path. If a V2 cutover fails mid-flight,
  recovery is manual via `ops/UPDATER-V2-LIFECYCLE.md` §6 and the bootstrap
  recovery runner (`ops/UPDATE-SYSTEM.md`), not an automated legacy rollback.
- **Mitigation:** V2 rollback (`FrontendOperationService::rollbackWithNonce`,
  via the Filament cutover UI) and the recovery runbook remain the supported
  recovery paths. The staging drill is still strongly recommended before the
  next production release, now as validation rather than a deletion gate.

## Implementation log

- **2026-09-18 — TICKET-12 done:** `App\Support\UpdaterConfig` + `updater:doctor` + production boot assertion; `.env.example` updated so V2 is the default path with required-when-enabled keys.
- **2026-09-18 — TICKET-04 done:** the routing manifest (fetched as a separate, unsigned release asset) is now cross-checked against the authenticated copy embedded in the signed tarball via `ArtifactVerifier::verifyManifestMatchesArtifact`, called in `RunSystemUpdate` after signature + tar-safety verification and before any install/mutation. The release pipeline already embeds and re-extracts the same `manifest.json`, so legitimate releases match by construction; no workflow change was needed. The `UpdaterLocRatchetTest` baseline was raised 12955 → 13036 to admit this security-motivated addition (per the ADR-001 sealed-updater policy).
- **2026-09-18 — TICKET-10 done:** published `ops/UPDATER-V2-LIFECYCLE.md` — an authoritative state diagram, operator-gate table, status/journal-phase mapping, and the `cutover_recovery_required` recovery runbook, derived from the code. Cross-linked from `ops/UPDATE-SYSTEM.md` and the `FrontendOperationService` docblock. Docs only; no code behavior change.
