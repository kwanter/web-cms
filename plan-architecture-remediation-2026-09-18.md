# Architecture Remediation Spec — PN Tanah Grogot Web CMS

**Date:** 2026-09-18
**Author:** Architecture audit (Kiro)
**Scope:** Full repository — Laravel 12 backend (`backend/`), Next.js 16 frontend (`frontend/`), self-updater (`packages/updater/`), and repo hygiene.
**Status:** Draft for review

---

## 1. Purpose

This document consolidates a three-pass architecture audit into a prioritized, ticketable remediation plan. It is deliberately opinionated about severity and sequencing. Each work item is written to be picked up independently, with a clear problem statement, acceptance criteria, and effort estimate.

**Guiding judgment from the audit:** this is a mature, well-engineered codebase. The problems are not sloppy code — they are *structural seams*, *fail-open defaults*, and *complexity disproportionate to the deployment context* (a single-node cPanel-hosted district-court website maintained by a small IT staff). Remediation should bias toward **reducing surface area and making defaults fail-closed**, not adding more machinery.

---

## 2. What was audited and what was not

**Read in full or substantially:**
- Backend: `routes/api.php`, `Admin/PostController`, `Public/PostController`, `ValidateApiSignature` middleware, `config/cors.php`, `config/sanctum.php`, contract tests.
- Frontend: `proxy.ts`, `api-config.ts`, `cms-transport.ts`, `cms-admin/core.ts`, `cms-types.ts`.
- Updater: `SystemUpdateController`, `RunSystemUpdate` job, `ArtifactVerifier`, `ArtifactDownloader`, `GitHubReleaseClient`, `ReleaseInstaller`, and the V2 core (`FrontendOperationService`, `Journal`, `JournalPhase`, `LifecycleStatus`, `RenameBoundary`, `NonceAuthority`, `PathValidator`).

**NOT verified (assumptions flagged in tickets):**
- Test suites and builds were **not executed**. Claims about test behavior are from reading, not running.
- V2 phase classes (`StagePhase`, `ActivatePhase`, `RollbackPhase`, `VerifyPhase`, `ReconcilePhase`), `SchemaLifecycle`, and `V2/Support/` were not read line-by-line.
- Integration importers (SIPP, WordPress, YouTube, RSS) were not audited.
- Production `.env` values are unknown — several tickets depend on confirming actual deployed config.

---

## 3. Severity model

| Level | Meaning |
|-------|---------|
| **P0** | Security/correctness risk on a live public/government system, or a decision that blocks other work. Address first. |
| **P1** | Real architectural risk or maintenance hazard; schedule deliberately. |
| **P2** | Hygiene, consistency, and maintainability; opportunistic. |

---

## 4. Findings summary

| ID | Finding | Area | Severity |
|----|---------|------|----------|
| F1 | Public API serializes raw Eloquent columns; guarded only by a *negative* leak-test (fail-open) | Backend | **P0** |
| F2 | `UPDATER_V2_ENABLED` production value unknown — decides whether ~35-class V2 engine is load-bearing or dead weight | Updater | **P0** (decision gate) |
| F3 | Cross-origin cookie auth couples 4 values across 2 runtimes; hardcoded default CORS origin | Auth | **P1** |
| F4 | Update manifest (steers install path) is an unsigned network asset | Updater | **P1** |
| F5 | Legacy cPanel install runs `migrate --force` with only file-level rollback | Updater | **P1** |
| F6 | Legacy and V2 update paths coexist — double the reasoning surface | Updater | **P1** |
| F7 | Frontend TS types + generated OpenAPI spec are parallel truths synced only by tests; no codegen | Contract | **P1** |
| F8 | Duplicated post-query orchestration across public/admin controllers (no `PostService`) | Backend | **P2** |
| F9 | Repo hygiene: 91 tracked already-ignored tool files; 22 MB untracked duplicate `backend/` tree in `.kilo/`; `frontend/server.js` hand-edited | Hygiene | **P2** |
| F10 | No single state diagram / operator runbook for the V2 lifecycle (24 statuses × 35 phases) | Updater | **P1** |
| F11 | Two divergent pagination envelopes (flat public vs nested admin) hand-modeled on the client | Contract | **P2** |

---

## 5. Prioritized work items (tickets)

### P0 — Address first

---

#### TICKET-01 — Convert all public API endpoints to positive-whitelist API Resources

**Finding:** F1
**Area:** `backend/app/Http/Controllers/Api/V1/Public/*`, `backend/app/Http/Resources/Api/V1/Public/*`

**Problem.** Several public endpoints return raw Eloquent model serialization (`response()->json($model)` / `->resolve()` of models with all columns). The contract is held by a *negative* guard — `PublicWireShapeSnapshotTest` and `PublicPostContractTest` enumerate columns that must **not** leak (`is_temporary`, `temp_expires_at`, `featured_image_disk`, `sync_to_gallery`, `is_featured`, `media_items`). This is fail-open: any new sensitive column on a public model is exposed by default until someone remembers to add it to the leak list. On a government/judicial site this is an unacceptable default posture.

**Change.** Every public endpoint must return through an API Resource that **whitelists** the exposed fields. `PublicPostResource` already exists and is used in places — extend the pattern to every public payload (posts, pages, gallery, applications, case-statistics, surveys, jadwal-sidang, homepage, chrome, navigation, search, rss). Public payloads should also drop internal-only fields the frontend never reads (`disk`, `post_id`, `is_active`, raw timestamps where not needed).

**Acceptance criteria.**
- [ ] No public controller returns a raw model or raw `->toArray()`; all go through a `Public\*Resource`.
- [ ] Contract tests are rewritten as **positive** assertions (exact allowed key set) — keep the existing leak-guard tests as a backstop.
- [ ] `frontend/src/lib/cms-types.ts` `Api*` types updated to match the trimmed shapes; mappers adjusted.
- [ ] Regenerate `openapi.json` (`composer scramble:export`); `OpenApiSpecShapeTest` passes.
- [ ] Backend + frontend test suites pass.

**Effort:** L (multi-endpoint, both repos). **Risk:** Medium — coordinated contract change; do it endpoint-by-endpoint behind the contract tests.

---

#### TICKET-02 — Decide and document the updater strategy: is V2 live?

**Finding:** F2, F6 (decision gate for TICKET-10, TICKET-11, TICKET-12)
**Area:** `packages/updater`, `backend/config/updater.php`, ops

**Problem.** The repo carries two full update mechanisms: the legacy in-place cPanel/VPS installer and the ~35-class V2 two-phase state machine, gated by `UPDATER_V2_ENABLED` / `UPDATER_LEGACY_ENABLED`. If production runs legacy (plausible — ops docs describe restarting Node from the cPanel UI, not the nonce cutover flow), then V2 is dormant code carrying full maintenance, audit, and comprehension weight while protecting nothing. Running both is the worst option: every change must be reasoned about twice.

**This ticket is a decision, not code.** It blocks the other updater tickets.

**Tasks.**
- [ ] Read production `.env` (or deployment templates in `ops/`) and record actual values of `UPDATER_ENABLED`, `UPDATER_V2_ENABLED`, `UPDATER_LEGACY_ENABLED`, `UPDATER_DRIVER`.
- [ ] Confirm with the operator which cutover flow they actually use.
- [ ] Decide: **(A)** commit to V2 and retire legacy, or **(B)** retire V2 and keep the hardened legacy path. Do not keep both.
- [ ] Record the decision as an ADR in the repo.

**Acceptance criteria.**
- [ ] Written decision (A or B) with the production config evidence that justifies it.
- [ ] Follow-up tickets (10/11/12) re-scoped or closed per the decision.

**Effort:** S (investigation + decision). **Risk:** Low, but high leverage.

---

### P1 — Schedule deliberately

---

#### TICKET-03 — Consolidate and validate the auth/CORS/session config surface

**Finding:** F3
**Area:** `backend/config/cors.php`, `backend/config/sanctum.php`, `frontend/src/proxy.ts`, `frontend/src/lib/api-config.ts`, ops env docs

**Problem.** The admin SPA uses stateful Sanctum cookie auth across two origins. Correctness depends on **four values aligning across two runtimes**: `FRONTEND_URL` (CORS allowed origin), the browser's actual origin, `SANCTUM_STATEFUL_DOMAINS`, and the Next `SESSION_COOKIE` name (used by `proxy.ts`'s presence-only gate, bound at module load). A mismatch produces silent 401/419 errors that are hard to diagnose. `config/cors.php` also hardcodes a **default allowed origin** (`test.pn-tanahgrogot.go.id`) — if `FRONTEND_URL` is unset in production, the *test* origin is silently allowed.

**Change.**
- [ ] Document the four-value relationship in one place (`ops/ENVIRONMENT.md`) as an explicit alignment table.
- [ ] Add a boot-time validation check (e.g. a service-provider assertion or an artisan `updater:doctor`-style command) that fails loudly when CORS origin, Sanctum stateful domains, and the session cookie name are inconsistent or defaulted in production.
- [ ] Remove the hardcoded `test.*` default origin; require `FRONTEND_URL` explicitly in production (fail closed if absent).

**Acceptance criteria.**
- [ ] Production with a misaligned config fails at boot with a clear message, not at runtime with a 419.
- [ ] No hardcoded environment-specific origin remains in `cors.php`.
- [ ] `ops/ENVIRONMENT.md` documents the alignment requirement.

**Effort:** M. **Risk:** Medium — touches auth; test the login flow end-to-end after.

---

#### TICKET-04 — Sign the update manifest (or move it inside the signed artifact)

**Finding:** F4
**Area:** `packages/updater/src/GitHubReleaseClient.php`, `RunSystemUpdate`, `ArtifactVerifier`, V2 `PackageManifestValidator`

**Problem.** `manifest.json` is fetched as a **separate GitHub release asset** and drives install routing (`package_kind`, `requires_updater_protocol`, `version`, two-phase decisions). The Ed25519 signature covers the **artifact hash only**, not the manifest. So unsigned network input steers the install path. There is a version cross-check (`requested !== resolved → refuse`), but the manifest's control fields themselves are not authenticated.

**Change.** Either:
- **(preferred)** Move `manifest.json` inside the signed `.tar.gz` and read it post-extraction, so the signature covers it; or
- Sign the manifest separately (second `.sig`) and verify it before trusting any field.

**Acceptance criteria.**
- [ ] No install-routing decision is made from an unsigned/unverified manifest field.
- [ ] Release workflow updated to produce the signed manifest.
- [ ] Test proves a tampered manifest is rejected before any filesystem work.

**Effort:** M. **Risk:** Medium — coordinated with the release pipeline. **Depends on:** TICKET-02 decision (routing lives in both paths).

---

#### TICKET-05 — Separate schema migration from file swap in the legacy install path

**Finding:** F5
**Area:** `packages/updater/src/ReleaseInstaller::installForCpanel`

**Problem.** The legacy cPanel path runs `php artisan migrate --force` in the middle of the copy/cache-rebuild sequence, under maintenance mode. `BackupManager` backs up **files** (directory copy), not schema. If a migration applies and a later step or the smoke test fails, the database schema has advanced while code may be rolled back — the highest-consequence failure mode, on a live court database, with no schema rollback.

**Change.**
- [ ] Gate `migrate --force` behind a reversible-migration check, or take a DB snapshot/dump immediately before migrating and record its path on the `SystemUpdate` row.
- [ ] On smoke failure after migration, surface an explicit "schema advanced; manual DB restore may be required" state rather than a generic `failed`.
- [ ] Document the DB-restore procedure in `ops/`.

**Acceptance criteria.**
- [ ] A pre-migration DB backup exists and is referenced on the update row before any `migrate --force` in the legacy path.
- [ ] Smoke failure after migration produces a distinct, actionable status.

**Effort:** M. **Risk:** Medium. **Depends on:** TICKET-02 (skip if legacy is retired).

---

#### TICKET-06 — Introduce OpenAPI-driven type generation for the frontend

**Finding:** F7, F11
**Area:** `frontend/src/lib/cms-types.ts`, `cms-admin-types.ts`, `backend/storage/api-specs/openapi.json`, frontend build

**Problem.** The frontend hand-maintains TypeScript mirrors of the API in `cms-types.ts` / `cms-admin-types.ts`, while the backend independently generates `openapi.json` via Scramble. These are two parallel descriptions of one wire, kept in sync only by contract tests — the frontend does **not** consume the generated spec. A backend field rename surfaces as `undefined` at runtime unless a snapshot test happens to catch it. The public and admin planes also expose two different pagination envelopes, both hand-modeled.

**Change.**
- [ ] Add a codegen step that generates TS types from `openapi.json` (e.g. `openapi-typescript`) into a generated module.
- [ ] Migrate `Api*` / `Admin*` types to consume the generated types (mappers keep translating generated → view models).
- [ ] Wire codegen into CI so a spec change that isn't reflected fails the build.
- [ ] (Stretch) Normalize the two pagination envelopes, or at least model them from the generated spec rather than by hand.

**Acceptance criteria.**
- [ ] Frontend wire types are generated from the spec, not hand-written.
- [ ] CI fails when the spec and generated types drift.

**Effort:** L. **Risk:** Low-Medium — mostly additive. **Depends on:** TICKET-01 (do after public shapes are finalized so codegen targets the trimmed contract).

---

#### TICKET-10 — If V2 stays: publish a lifecycle state diagram and operator runbook

**Finding:** F10
**Area:** `packages/updater/src/V2`, `ops/`

**Problem.** The V2 lifecycle has ~24 statuses (`LifecycleStatus`) and ~35 journal phases (`JournalPhase`), partitioned into overlapping sets (`postClaimResumable`, `awaitingOperator`, `terminal`, `afterFirstRename`). Correctness is non-local: a safe change requires holding the 4-level lock order, the `firstRenameSucceeded` flag machine, journal-phase ordering, and the nonce lifecycle in mind at once. The commit history (`H1`, `L2`, `M5`, `Finding 9`) shows these interactions have already produced subtle resume bugs. There is no single authoritative diagram, and the `CUTOVER_RECOVERY_REQUIRED` terminal state needs a documented manual recovery procedure.

**Change.**
- [ ] Author a state diagram (statuses → transitions → operator gates → journal phases) in `ops/`.
- [ ] Document the manual recovery procedure for `CUTOVER_RECOVERY_REQUIRED` and `compensation_failed`.
- [ ] Cross-link from the code (facade docblock → diagram).

**Acceptance criteria.**
- [ ] A maintainer can trace any status to its legal next states and the operator action required, from one document.
- [ ] Recovery from every terminal-failure state is documented.

**Effort:** M. **Risk:** Low. **Depends on:** TICKET-02 = decision A.

---

#### TICKET-11 — Retire the non-chosen update path

**Finding:** F6
**Area:** `packages/updater`, `ReleaseInstaller`, `config/updater.php`

**Problem.** Legacy and V2 coexist. Whichever TICKET-02 does not choose is dead weight that still gets read, maintained, and reasoned about on every change.

**Change.**
- [ ] Delete the non-chosen path and its config keys, tests, and dead branches (`requiresTwoPhaseFrontend` fall-throughs, `legacy_enabled` gates, etc.).
- [ ] Collapse the config surface accordingly (see TICKET-12).

**Acceptance criteria.**
- [ ] Only one install path remains in the code; no `v2_enabled`/`legacy_enabled` branching.
- [ ] Test suite green after removal.

**Effort:** M-L. **Risk:** Medium — deletion of privileged code; do behind tests. **Depends on:** TICKET-02.

---

### P2 — Opportunistic

---

#### TICKET-08 — Extract a `PostService` to de-duplicate post-query orchestration

**Finding:** F8
**Area:** `backend/app/Http/Controllers/Api/V1/{Admin,Public}/PostController`

**Problem.** Public and admin `PostController`s independently build published-post queries, relation-loading rules (`with(['media','author',...])`), and status handling. `app/Actions` has one file and there is no `PostService`, so these rules live inline in two places. This is a maintainability smell, not a risk — the controllers are otherwise disciplined (FormRequests, traits, injected services, policies).

**Change.**
- [ ] Extract shared query/relation-loading logic into a `PostService` (or query-builder scopes on the `Post` model).
- [ ] Both controllers consume it; no duplicated relation lists.

**Acceptance criteria.**
- [ ] Relation-loading and published-scope rules exist in exactly one place.
- [ ] Behavior unchanged; contract tests still pass.

**Effort:** M. **Risk:** Low.

---

#### TICKET-09 — Repo hygiene: untrack ignored tooling, remove the duplicate source tree

**Finding:** F9
**Area:** repo root, `.gitignore`, `.kilo/`

**Problem.** The repo tracks 1,354 files; **91** are already-`.gitignore`d agent-tool files still tracked (committed before the ignore rules — `.claude/`, `.hermes/`, `.planning/`, `.obsidian/`, `.agents/`, `.codex/`, `.learnings/`, `.audit-2026-06-23/`). Separately, `.kilo/` is a **22 MB untracked directory containing a full parallel copy of `backend/`** (its own config + tests) — an agent worktree that pollutes searches and invites editing the wrong copy. `frontend/server.js` (a generated Next standalone file) shows up hand-edited in the working tree.

**Change.**
- [ ] `git rm -r --cached` the already-ignored tooling directories (verify each is genuinely ignored first; do not delete working copies the operator relies on).
- [ ] Remove or relocate the `.kilo/worktrees/*` duplicate tree; ensure `.kilo/` is ignored.
- [ ] Decide whether the 10 root `plan-*.md` files belong in `docs/` or out of the repo; they are currently tracked and not ignored.
- [ ] Stop hand-editing `frontend/server.js`; if a customization is needed, move it out of the generated file.

**Acceptance criteria.**
- [ ] `git ls-files` no longer lists files matched by `.gitignore`.
- [ ] No second copy of `backend/` on disk inside the repo.
- [ ] Tracked file count materially reduced; documented what was removed.

**Effort:** S. **Risk:** Low — but confirm nothing tracked is load-bearing before removing.

---

#### TICKET-12 — Collapse the updater config surface (~75 keys)

**Finding:** F2 (follow-on), F6
**Area:** `backend/config/updater.php`

**Problem.** `config/updater.php` exposes ~75 env-driven keys (lock names, lease durations, several probe URLs and skip flags, `node_uid`/`node_gid`, distinct control/staging/backup/release roots). Each is a foot-gun; `PathValidator` exists largely to defend against misconfiguration of this surface.

**Change.**
- [ ] Group keys by driver (`cpanel`/`vps`) and provide validated presets.
- [ ] Add a single startup validation (`updater:doctor` command or provider assertion) that fails fast with one clear message rather than surfacing misconfig mid-install.
- [ ] Remove keys belonging to the retired path (after TICKET-11).

**Acceptance criteria.**
- [ ] Invalid updater config is caught at boot/CLI, not mid-install.
- [ ] Key count reduced; each remaining key documented.

**Effort:** M. **Risk:** Low. **Depends on:** TICKET-02, TICKET-11.

---

## 6. What to explicitly keep (do not "fix")

The audit found genuinely strong work that should be preserved and treated as reference patterns:

- **`NonceAuthority`** — human-gated, session-bound, phrase-confirmed authorization for destructive operations. Keep it regardless of which install path survives.
- **`ArtifactVerifier` / `ArtifactDownloader`** — fail-closed Ed25519 verification, host-allowlisted redirect-revalidating downloads, non-regular tar-member rejection with an `exec()`-free fallback for cPanel.
- **Argv-only process execution** with a structurally-whitelisted Node restart command (`hash_equals` against a fixed argv prefix).
- **Versioned API namespacing** and per-route rate limiting in `routes/api.php`.
- **The signed public transport** deliberately bypassing Next's fetch cache to avoid unstable cache keys.
- **`PathValidator`** — symlink rejection, same-filesystem checks, containment assertions. (Its complexity is a symptom of the config surface, not a fault in the class.)

---

## 7. Suggested sequencing

```
Phase 0 (decisions + safety):   TICKET-02  →  TICKET-01
Phase 1 (auth + supply chain):  TICKET-03, TICKET-04, TICKET-05
Phase 2 (contract + updater):   TICKET-06, TICKET-11 → TICKET-12, TICKET-10
Phase 3 (hygiene + cleanup):    TICKET-08, TICKET-09
```

- **TICKET-02 first** — it re-scopes or closes 10/11/12/05/04.
- **TICKET-01 is the highest-value security fix** and is independent of the updater decision; start it in parallel with 02.
- **TICKET-09 (hygiene)** can happen any time; it's low-risk and reduces noise for every other ticket.

---

## 8. Open questions for the operator / owner

1. What is the production value of `UPDATER_V2_ENABLED`? (Blocks TICKET-02.)
2. Which cutover flow is actually used in production — the cPanel UI Node restart (legacy) or the nonce-gated V2 cutover?
3. Is `FRONTEND_URL` explicitly set in production, or is the hardcoded `test.*` CORS default in effect?
4. Should root `plan-*.md` planning docs live in the repo (`docs/`) or be moved out entirely?
5. Are the integration importers (SIPP/WordPress/YouTube/RSS) in scope for a follow-up audit pass? They were not reviewed here.
```
