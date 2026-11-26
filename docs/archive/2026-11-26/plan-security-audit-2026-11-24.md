# Security Audit Plan: 2026-11-24

**Status:** PROPOSED. Nothing executed. Execution starts only after the
operator confirms the decisions listed at the end of this file.

> **For agentic workers:** run the `security-audit` skill in full audit mode
> with profile `standard`. The parent agent is the only writer of shared run
> files and of the coverage ledger. Stop at Checkpoint A and Checkpoint B.
> Never modify target source, dependencies, or deployment state in this run.

## Objective

Produce an independently verified list of source-grounded security
vulnerabilities and prioritized leads for `web-cms` at `master` `c591aa97`
(`VERSION` 1.22.6).

Success means:

1. `validate-findings.cjs` and `validate-coverage-ledger.cjs` both pass.
2. Every retained record has an independent Phase 3 and Phase 5 verification.
3. Every open lead from prior runs has a current disposition.
4. The run ends `complete`, or `incomplete` with an exact reason and gap list.
5. A redacted record exists at `docs/audit-2026-11-24/` and in
   `docs/INDEX.md`.

The audit reports and recommends. It does not fix.

## Baseline

Facts that shape this run. All were read from the repo, CI, and prior run
directories on 2026-11-24. No scan was executed.

- **`run-4`, 2026-10-30, last full attempt.** Profile `standard`. Incomplete:
  45 ledger units (18 covered, 4 candidate, 23 blocked), 0 confirmed, 30
  leads. 29 of 30 verifiers stalled on provider limits. Ledger invalid.
- **`run-5`, 2026-11-20, last pass.** Profile `quick`, scoped, source-only.
  6 confirmed, 2 needs validation, 1 rejected. Updater V2 and WordPress
  importer reviewed at trust boundaries only. No dynamic testing.
- **Remediation, PR #113, 2026-11-20.** Fixed in code: Next.js bump, legacy
  signature query binding, PDF reference index, iframe allowlist, storage
  handler denial in the package. Partial: dump untracked and gated,
  credential rotation pending. Deferred: nonce CSP (ADR-004).
- **Credential rotation.** The evidence table in
  `ops/SECURITY-ROTATION-2026-11-20.md` is empty on every row. The exposed
  keys are to be treated as compromised. Operator action, outside this audit.
- **Git history.** Rewritten on 2026-11-21. Prior run source refs
  (`01bdce4a`, `d556066d`) no longer exist. Old commits remain reachable
  through GitHub `refs/pull/*`.
- **Source change since the `run-4` snapshot.** 259 files, 24,263 insertions,
  11,451 deletions (baseline `1a1a4a92`). No source change since 2026-11-21.
- **CI on `master`.** All 6 push runs since 2026-11-21T14:47 failed. Backend
  CI run `44917662152` is annotated as not started: account payments failed
  or the spending limit was reached. No CI gate result exists for the current
  `master`.
- **Open dependency work.** 7 open Dependabot pull requests (#125 to #131),
  1 open Dependabot alert.

Why a new run is justified: `run-4` never reached verification and its
coverage predates about 24,000 changed lines. `run-5` was source-only, so
behavior-dependent leads could not be settled. This run adds a sandbox and
processes the inherited backlog first.

## Scope

### In scope

- **Backend application.** Paths: `backend/app`, `backend/routes`,
  `backend/config`, `backend/resources/views`, `backend/database`. Size:
  `app` 22,659 LOC in 235 files, `config` 2,153 LOC, `routes` 369 LOC with
  117 route declarations in `api.php`. Prior coverage: `run-4` partial,
  `run-5` boundaries.
- **Updater and recovery.** Paths: `packages/updater/src`,
  `backend/recovery/bootstrap-v1.php`. Size: 12,609 LOC in 59 files. Prior
  coverage: boundaries only.
- **Frontend.** Paths: `frontend/src`, `frontend/scripts`,
  `frontend/next.config.ts`. Size: 94,054 LOC in 547 files, including
  co-located tests and styles. Prior coverage: `run-4` partial, `run-5` only
  `src/lib` and `app/api`.
- **Ops and deploy.** Paths: `ops/`, `docker/`, `docker-compose.yml`,
  `backend/public/.htaccess`. Size: 15,442 LOC in 71 files. Prior coverage:
  partial.
- **CI and release.** Paths: `.github/` (4 workflows), `.githooks/`,
  `.gitleaks.toml`. Size: 1,529 LOC in 7 tracked files. Prior coverage:
  `run-4` partial.
- **Dependencies and history.** Paths: `backend/composer.lock`,
  `frontend/package-lock.json`, full history and `refs/pull/*`. Prior
  coverage: advisories in each prior run.

### Out of scope

- Any request to production or test hosts, the SIPP provider, Google, or
  GitHub release services. Deployment facts become owner-observed checks.
- Third-party dependency internals. Only advisories and reachability.
- Fixing code, rotating credentials, purging GitHub PR refs, implementing
  ADR-004 nonce CSP. Each is a separate decision.
- Performance, code quality, and accessibility.
- cPanel account, web server, and network configuration not in the repo.
- The untracked one-shot extractor used in the 2026-11-21 deploy. It is not
  in the repo, so it cannot be reviewed.

## Assumptions and constraints

- The worktree stays at `c591aa97` for the whole run. A commit during the run
  invalidates the evidence of every unit it touches.
- The repository stays private. The record committed under `docs/` is
  redacted and contains no secret value or live-probe step.
- Deployed configuration is not source-visible. A claim that depends on it
  becomes `needs_validation` with an owner-observed check, never a severity.
- Effort and invocation counts below are estimates derived from `run-4`
  data, not measurements.
- The sandbox used by `run-4` (Colima profile `audit-cms`) is not usable: the
  `colima` binary is missing and no Docker daemon other than the active
  context `kiri` is reachable. That daemon holds no PHP or Node image.

## Rules of engagement

1. Source is read-only. The parent writes only run files, then
   `docs/audit-2026-11-24/`, the `docs/INDEX.md` entry, and this plan's
   archive entry.
2. No live probing. Production and test hosts, providers, and release
   services are never contacted.
3. Target-controlled execution (PHPUnit, Vitest, fixtures, probe scripts)
   runs only inside the sandbox, starting from the `run-4` recipe: no
   network, empty allowlisted environment, read-only root and mounts,
   scratch-only writes, dropped capabilities, and explicit CPU, memory,
   process, file-size, and wall-clock limits. If one control cannot be
   enforced, nothing executes and the exact blocker is recorded.
4. Agents never read or quote `cms-export.sql`, `dist/`, `*.zip`, `*.tar.gz`,
   `.env*` files other than `.example` templates, `backend/storage`, or
   `backend/bootstrap/cache`. Secret-shaped values are redacted from every
   artifact.
5. Output goes to a new `~/security-audit-skill/web-cms/run-6/`. Directories
   `run-1` to `run-5` are read-only inputs.
6. At most 5 agents run at once. Verifiers run in batches of 5.
7. Agent results follow the raw-JSON contract of the skill. A prose-wrapped
   or schema-invalid return is discarded and re-run with a fresh agent. The
   parent never repairs it.
8. No dependency installs by the audit. Tools are limited to those present
   locally (semgrep CLI, grype, Docker, Composer, npm, jq) plus advisory
   databases queried by `composer audit`, `npm audit`, and the Dependabot
   API. Image preparation for the sandbox is the only network download, and
   the operator approves it in Decision 2.
9. The updater is sealed (ADR-001). It is audited read-only. Any fix there
   goes to the remediation plan and requires deploy-pipeline testing.
10. Never run `php artisan optimize:clear` or `composer test` on the host
    working tree. `composer test` deletes `bootstrap/cache/*.php` and PHPUnit
    reads the dev `.env`. The dev database is never touched.
11. The security hook can block Bash commands that touch `ops/scripts` paths
    or that name the Next.js standalone entry file. Such steps run through a
    script file kept outside the repo.

## Method

The six phases of the skill run in order. The ledger unit is the audit's
vertical slice: one entry surface, one trust boundary, one attack class,
traced from input to sink with a bounded local check where possible.

### Phase 0 Preflight

Parent work, inline, no agents.

- [ ] Confirm the tree is clean at `c591aa97` and record `source_ref`.
- [ ] Confirm `run-6` does not exist, create it, and write
      `run-metadata.json`.
- [ ] Probe the Docker daemon for every sandbox control in Rule 3.
- [ ] If Decision 2 approves it, prepare the sandbox images on the parent
      side: a PHP 8.3 CLI image with the extensions the backend suite needs
      (`run-4` showed `ext-gd` is required) and a Node 22 image that already
      contains the `npm ci` output, because the local `node_modules` was
      installed for macOS.
- [ ] Collect dependency advisories:

  ```sh
  cd backend && composer audit --no-dev; composer audit
  cd ../frontend && npm audit --omit=dev; npm audit
  gh api 'repos/kwanter/web-cms/dependabot/alerts?state=open&per_page=100' \
    --jq 'length'
  ```

- [ ] Sweep tracked files and history for secret-shaped material with the
      semgrep secrets rules and `ops/scripts/secrets-scanner.sh`. Record
      counts and paths only. Confirm in a disposable mirror clone that both
      dump paths are absent from branches and tags and reachable only through
      `refs/pull/*`.
- [ ] Run static sweeps with local semgrep rule packs for PHP, Laravel,
      Next.js, TypeScript, and security audit patterns. Tool output is
      candidate input only.
- [ ] Run both test suites in the sandbox to record pre-existing failures.
      Last recorded counts at PR #113: 1,736 backend and 1,864 frontend tests.

### Phase 1 Reconnaissance

- [ ] Launch the 4 baseline research agents and 2 focused agents: one for the
      updater, recovery, and bootstrap runners, one for CI, release, and ops.
- [ ] Load prior runs `run-2` to `run-5`. Classify every record as
      same-source confirmed, changed-source, needs validation, deferred, or
      rejected. Treat every `run-4` unit as changed-source.
- [ ] Write `architecture.md` (cap about 1,000 words) and select companion
      files from the boundaries found.
- [ ] Write `coverage-ledger.json` and run `validate-coverage-ledger.cjs`.
- [ ] Checkpoint A: report the unit count, the wave 1 size, the invocation
      estimate against the budget, the sandbox probe result, and the advisory
      and secret-sweep summary. Pause for operator approval.

### Phase 2 Hunting waves

- [ ] Wave 1 in the priority order below. Each hunter returns one raw JSON
      object.
- [ ] Run each requested local check as a parent-executed container. The
      parent captures stdout as evidence. Scratch files are not promoted
      unless the skill's promotion procedure is satisfied.
- [ ] Run the post-wave critic.
- [ ] Checkpoint B: report units closed, candidates so far, and invocations
      spent. The operator chooses to continue the waves or to stop hunting
      and proceed to validation with the gap disclosed.
- [ ] Run further waves while the critic accepts new units, then the
      final-clean critic.

### Phase 3 Candidate validation

- [ ] One fresh verifier per candidate, in batches of 5. The verifier tries
      to refute the candidate from source and bounded local evidence.

### Phase 4 Structured output

- [ ] Write `findings.json` sorted by fingerprint and run both validators.

### Phase 5 Final record verification

- [ ] One fresh verifier per retained record, in batches of 5. A material
      replacement goes to another independent verifier.

### Phase 6 Reports

- [ ] Derive `REPORT.md`, `FINDINGS-DETAIL.md`, and `NEEDS-VALIDATION.md`
      from the final records in `run-6`.
- [ ] Copy a redacted record to `docs/audit-2026-11-24/`, add the
      `docs/INDEX.md` entry, and run the tracked-secret gate on the result:
      `bash ops/scripts/check-tracked-secrets.sh`.
- [ ] Archive this plan with `ops/scripts/archive-plan.sh`.
- [ ] Stop. A remediation plan is a separate decision.

## Priority focus areas

Hunting order follows the skill's ranking: lowest-trust entry first, then the
boundaries protecting credentials, code execution, and release authority.

1. **Inherited leads.** Starting paths: prior run directories, then the cited
   source paths. Already source-grounded, never independently verified.
2. **Changed since `run-5`.** Starting paths: files in the File Map of
   `plan-security-remediation-2026-11-20.md`. Security fixes merged
   2026-11-20, no audit pass since.
3. **Unauthenticated surface.** Starting paths: `backend/routes/`, the 10
   classes in `backend/app/Http/Middleware/`,
   `backend/app/Http/Controllers/Api/V1/Public/`, `frontend/src/app/api/`.
   Lowest-trust principal.
4. **Updater, recovery, and bootstrap runners.** Starting paths:
   `packages/updater/src`, `backend/recovery/bootstrap-v1.php`,
   `ops/bootstrap/`, `ops/scripts/restart-app.php`. Code execution and
   release authority. Updater internals reviewed at trust boundaries only.
5. **Admin identity and session lifecycle.** Starting paths:
   `backend/app/Http/Controllers/Api/V1/Admin/`, `backend/app/Filament/`,
   policies. Most inherited leads live here.
6. **Content and media lifecycle.** Starting paths:
   `backend/app/Services/Media/`, `backend/app/Support/Media/`,
   `backend/app/Support/Content/`, `backend/config/purifier.php`. Trash,
   restore, duplicate, and publish transitions.
7. **Integrations and import.** Starting paths:
   `backend/app/Services/Integrations/`, `backend/app/Support/Imports/`,
   `SafeOutboundUrl` callers. Outbound fetch, push tokens, gated importer.
8. **Frontend admin SPA and SSR.** Starting paths: `frontend/src/app/`,
   `frontend/src/components/`, `frontend/src/lib/`, `frontend/next.config.ts`,
   `frontend/scripts/`. Mostly outside the `run-5` scope.
9. **Supply chain, CI, and ops.** Starting paths: `.github/`,
   `ops/scripts/`, `docker/`, lockfiles, history and PR refs. CI gates are
   not running.

## Prior records to process

`run-5` holds 2 needs-validation records. `run-3` holds 7. `run-2` retained
5 leads. `run-4` left these 30 fingerprints without a conforming verification
(`all-source-reviewed-records.json`):

```text
admin-api.gallery-thumbnail-path-update-orphans-managed-posters
admin-api.gallery-update-destroys-media-without-media-delete-policy
admin-posts.cleanup-deletes-media-shared-with-duplicate
audit-logger:setting-value-secret-redaction
auth.admin-password-reset-does-not-revoke-sessions
auth.password-change-file-session-driver-no-revocation
auth.sipp-push-token-general-admin-authority
auth/session-mutable-nip-identity-reassignment
backup.database.dump-and-offhost-copy.permissions
bootstrap-v1/uploads-root-docroot-zip-persistence
integrations.rss.cross-source-guid-overwrite
media.bulk-download.interrupted-archive-retention
media.bulk-download.unbounded-archive-work
media/homepage-slide-owner-replacement
media/single-trash-bypasses-gallery-trash-policy
media/usage-resolver-ignores-content-anchors
public-cache/database-version-key-uninitialized
public-content/next-isr-unpublish-invalidation
release.split-packages.unsigned-manual-artifacts
rss-proxy-shared-public-read-rate-limit
sipp.public-jadwal-sidang.raw-payload-bypasses-parties-suppression
status-public-setting-homepage-token-disclosure
updater.backend-cutover-stage.webroot-env-exposure
updater.bootstrap.invalid-token-invalidates-recovery
updater.cutover.stale-nondatabase-session
visitors.proxy.unbounded-rate-limit-keys
wordpress-import:featured-media-public-disk-guard-gap
wordpress-import:unbounded-response-buffering
wordpress-import:unpinned-outbound-fetch
wordpress.import.arbitrary-user-ownership
```

`run-5` reports two of them as settled against newer source (the office-sync
token candidate stays rejected, the gallery media-destruction path is fixed
with a regression test). Phase 1 confirms both against current source instead
of assuming it.

## Deliverables

- `~/security-audit-skill/web-cms/run-6/`: `run-metadata.json`,
  `architecture.md`, `coverage-ledger.json`, `findings.json`, `REPORT.md`,
  `FINDINGS-DETAIL.md`, `NEEDS-VALIDATION.md`, and evidence under
  `agents/<id>/`.
- `docs/audit-2026-11-24/`: redacted `REPORT.md` and `findings.json` copy.
- `docs/INDEX.md`: one new entry under Archives.

## Definition of done

- [ ] Both validators pass on the final `findings.json` and
      `coverage-ledger.json`.
- [ ] Every `confirmed` record has a bounded local observed result and a
      fresh Phase 3 and Phase 5 verification.
- [ ] Every prior lead listed above has a current disposition: confirmed,
      needs validation, or rejected.
- [ ] `run_status` is `complete`, or `incomplete` with an exact reason and
      the gap is disclosed in the report.
- [ ] `git status --porcelain` shows only `docs/audit-2026-11-24/`, the
      `docs/INDEX.md` change, and the archived plan.
- [ ] No artifact under `docs/` contains a secret value or a live-probe step.

## Risks and failure modes

- **Agents stall on provider limits.** `run-4` lost 29 of 30 verifiers.
  Mitigation: cap concurrency at 5, batch verifiers, checkpoint between
  batches.
- **Nonconforming agent returns.** Seen in `run-4`. Mitigation: raw-JSON
  contract, mechanical check before acceptance, discard and re-run.
- **Coverage ledger turns invalid through bookkeeping errors.** Seen in
  `run-4`. Mitigation: parent-only writes, validator after every update,
  bounded unit count.
- **Sandbox cannot enforce one control, or the image lacks an extension.**
  `run-4` hit a missing `ext-gd`. Mitigation: capability probe in Phase 0,
  baseline suite in the same image, otherwise needs validation with the exact
  blocker.
- **Secret exposure through artifacts.** `cms-export.sql` still exists
  untracked at the repo root. Mitigation: Rule 4, redaction, tracked-secret
  gate on the docs change.
- **Output-directory collision overwrites a prior run.** Mitigation: verify
  `run-6` is absent, keep `run-1` to `run-5` read-only.
- **Prior source refs are gone after the history rewrite.** Mitigation:
  compare by path and content, treat `run-4` units as changed-source.
- **Static tool noise.** Mimosa baseline of 152 to 161 findings, largely
  clusters seen before and not all triaged. Mitigation: tool output is
  candidate input, every finding passes the candidate gate.
- **Budget runs out before validation completes.** Mitigation: reserve critic
  and verifier invocations per the skill's budget rule, validate in
  fingerprint order, report incomplete.
- **Scope creep into fixing.** Mitigation: findings carry a recommended
  smallest fix, no edits.
- **Worktree changes mid-run.** Mitigation: pin the run to `c591aa97`,
  re-open touched units.

## Rollback

The audit changes no source, dependency, deployment, or git history. New
items are the run directory outside the repo, the `docs/audit-2026-11-24/`
directory, one line in `docs/INDEX.md`, the archived plan, and disposable
sandbox images. Rollback is deleting those items and reverting the `docs/`
change.

## Decisions to confirm

1. **Profile.**
   - Recommended: `standard`, full scope, staged with two checkpoints.
   - Alternative: scoped `quick`, inherited leads plus changes since
     2026-11-20 only. Partial coverage by design.
2. **Dynamic checks.**
   - Recommended: prepare the sandbox and run bounded local checks. Needs
     network for image pulls and an in-image `npm ci`.
   - Alternative: source-only, as in `run-5`. Behavior-dependent leads end as
     needs validation.
3. **Agent budget.**
   - Recommended: hard cap of 120 agent invocations, reported at both
     checkpoints.
   - Alternative: no cap, or a different number.
4. **Record location.**
   - Recommended: working files in `run-6`, redacted copy committed to
     `docs/audit-2026-11-24/`.
   - Alternative: `run-6` only, nothing committed.
5. **Extra tools.**
   - Recommended: local tools only.
   - Alternative: also install gitleaks and trivy through Homebrew.

The default end state is the report. Fixes, a remediation plan, commits, and
the pull request for the record each need a separate instruction.

## Estimates

Basis: `run-4` used 46 agent directories over 8 hours 24 minutes and stopped
before validation. Both figures below are estimates. The `standard` row
assumes Decisions 1 and 2 as recommended.

| Option | Agent invocations | Running time |
| --- | --- | --- |
| `standard`, with sandbox | 80 to 120 | 10 to 16 hours |
| Scoped `quick`, source-only | 30 to 35 | 3 to 5 hours |
