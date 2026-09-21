# Implementation Plan: Consolidate all open PRs into master (v1.15.0)

## Objective

Merge all 12 open workstream PRs (#55–#66) into `master` in dependency order using **squash-per-PR** via `gh pr merge`, resolve the known cross-branch conflicts, regenerate the API spec **once** from merged code, verify full backend + frontend gates green on master, bump `VERSION` to **1.15.0** and tag **v1.15.0** (triggers the release workflow), then fully clean up branches, worktrees, and stale local branches.

## Scope

**In scope**
- Merging the 12 feature PRs to `master` (squash), including retargeting the 5 stacked PRs.
- Conflict resolution on generated artifacts, CI workflow, lockfile, shared TS types, docs.
- One consolidated spec regeneration (backend `openapi.json` → frontend `api-schema.ts` / `openapi.json`).
- `VERSION` bump + `v1.15.0` tag + release-workflow verification.
- Cleanup: merged branches (local + remote), `.kilo/worktrees/*` for merged branches, stale `fix/*-57` branches.

**Out of scope (operator-only follow-ups — record, do not attempt)**
- Adding the GitHub repo variable `UPDATER_RELEASE_SIGNING_PUBLIC_KEY` and verifying the draft-release `.sig`.
- Pinning the updater coverage floor after its first master CI run.
- Any cPanel deploy of the release artifacts.

## Context (self-contained — read this before touching anything)

**Repo**: headless CMS for PN Tanah Grogot (Indonesian district court). `backend/` = Laravel 12 (PHP 8.3+, Filament v4, Sanctum), `frontend/` = Next.js 16 (React 19, TS 5, Tailwind v4, Vitest). SQLite locally/in tests, MySQL 8 in prod. Deployed to cPanel via the in-repo Updater subsystem + tar release artifacts.

**Baseline state (verified 2026-09-20)**
- `master` = `974539a` = tag `v1.14.0`; `VERSION` file says `1.14.0`.
- CI: `.github/workflows/backend.yml` and `frontend.yml` run on **`push: branches: [master]`** and on PRs to master → master CI runs after every merge, so gate on it.
- `.github/workflows/release.yml` triggers on tags matching **`v*.*.*`** → pushing `v1.15.0` starts a release build.
- All 12 feature branches are pushed and in sync with origin **except** `feature/trash-semantics-2026-09-19`: the local branch ref is `eaf6b52` while **origin is `6c045a7`** (a parallel agent pushed more work). Always work from `origin/*` refs; never trust the stale local ref.
- Branches currently held by worktrees (cannot be checked out in the main checkout while held):
  - `.kilo/worktrees/remediation-fix` → `feature/remediation-2026-09-19`
  - `.kilo/worktrees/ui-followup` → `feature/admin-ui-followup-2026-09-19`
  - `.kilo/worktrees/updater-seams` → `feature/updater-seams-2026-09-19`
  - `.kilo/worktrees/wire-envelopes` → `feature/wire-typed-envelopes-2026-09-19`
  - `.kilo/worktrees/trash-fix` and `.kilo/worktrees/gratis-andesaurus` → **detached HEAD** (verify they hold no unique commits before removing)
- The **main checkout** is on `feature/settings-form-hook-2026-09-19` with known local dirt: `.opencode.json` (tool-managed) and `backend/composer.lock` (dev version string). Neither may be committed. There is also an untracked `.tmp-rfh-plan/` directory from another agent — leave it alone, never commit it.
- Stale local-only branches with no upstream: `fix/editor-tests-57`, `fix/plan-doc-57`, `fix/resource-hook-57`.

**Repo gotchas that will bite during integration**
- Never run `php artisan optimize:clear` (it calls `cache:clear` → hits the DB). Use `config:clear`, `route:clear`, `view:clear`, `event:clear`.
- `composer test` runs `ops/scripts/preflight.sh`, which **deletes `bootstrap/cache/*.php`** — don't run it while a dev server is mid-request.
- After any `packages/updater` change (or when switching branches), run `composer update web-cms/updater` in `backend/` — the shared vendor copy otherwise carries another branch's updater code (vendor skew has already caused false failures this cycle).
- Spec export **must use a file-backed SQLite DB**, not `:memory:` — `migrate` and `scramble:export` are separate processes.
- Wire shapes are pinned by contract tests in `backend/tests/Feature/Api/V1/Contract/`; `frontend/src/lib/cms-types.ts` + `cms-admin-types.ts` are the hand-maintained mirrors. If a contract test fails, the API changed — update **both** sides.
- Plans live at repo root as `plan-*.md` and are archived with `ops/scripts/archive-plan.sh`.

### The 12 PRs

| PR | Branch | Base | Workstream |
|----|--------|------|------------|
| #55 | `feature/remediation-2026-09-19` | master | Audit remediation: fail-closed release-digest signing, env-validator portability, archived-plan sync |
| #56 | `feature/updater-coverage-2026-09-19` | master | Updater coverage roster + `backend/phpunit-updater.xml` |
| #57 | `feature/ops-hygiene-2026-09-19` | master | Ops scripts / runbook hygiene |
| #58 | `feature/trash-semantics-2026-09-19` | master | Gallery trash semantics (origin tip `6c045a7`) |
| #59 | `feature/updater-seams-2026-09-19` | master | Updater contract ports + DI, LOC ratchet, signer scheme constant |
| #60 | `feature/wire-conformance-2026-09-19` | master | Wire conformance asserts (wire stack parent) |
| #61 | `feature/admin-ui-extraction-2026-09-19` | master | `AdminListShell` / `useResourceActions` / `ResourceDeleteDialog` (admin stack parent) |
| #62 | `feature/wire-typed-envelopes-2026-09-19` | #60 | Typed `{data}` envelopes + shared-cache versioning (`v=2`) |
| #63 | `feature/ci-spec-export-2026-09-19` | #62 | CI spec export from file-backed SQLite |
| #64 | `feature/admin-ui-followup-2026-09-19` | #61 | Remaining dialog-consumer migrations |
| #65 | `feature/settings-form-hook-2026-09-19` | #64 | `useSettingsForm` + settings-family pages |
| #66 | `feature/resource-form-hook-2026-09-19` | #65 | Editor resource-form hook |

> PR numbers for #55–#57 are inferred from branch/PR ordering observed this cycle. **Step 0.2 must confirm the real mapping with `gh pr list` before any merge.**

## Dependencies

- `gh` authenticated with merge rights; `git` ≥ 2.38; Node/npm and PHP 8.3 toolchains installed (`/opt/homebrew/bin` on PATH).
- `master` push access (Phase 4/5 push directly).
- No branch may be merged while its PR checks are red — fix on the branch first.

## Files / Areas Likely Affected

- Generated artifacts: `backend/storage/api-specs/openapi.json`, `frontend/openapi.json`, `frontend/src/lib/generated/api-schema.ts`, `frontend/src/lib/generated/api-conformance.ts`
- CI: `.github/workflows/backend.yml` (spec-drift block, updater refresh step, spec export job)
- Lockfiles: `backend/composer.lock` (path-package `extra.laravel.providers` metadata is load-bearing), `frontend/package-lock.json`
- Shared TS types: `frontend/src/lib/cms-types.ts`, `frontend/src/lib/cms-admin-types.ts`, `frontend/src/lib/cms-admin/*`
- Docs: `docs/api.md`, `docs/INDEX.md`, `docs/adr-*.md`, `docs/archive/**`
- Backend tests: `backend/tests/Unit/Updater/*` (LOC ratchet + roster), `backend/tests/Feature/Api/V1/Contract/*`
- Frontend: `frontend/src/components/cms/*`, `frontend/src/hooks/*`, `frontend/src/app/cms/dashboard/**`
- Root: `VERSION`, this plan file

## Implementation Steps

### Phase 0 — Preflight (no merges; stop-and-report on any red)

- [ ] **0.0** Commit this plan on master first (it is currently untracked in the main checkout, which sits on `feature/settings-form-hook-2026-09-19`):
  ```bash
  git stash push -u -- plan-integration-2026-09-20.md   # only if a checkout switch complains
  git checkout master && git pull --ff-only
  git stash pop || true
  git add plan-integration-2026-09-20.md
  git commit -m "docs: add integration plan for consolidating PRs #55-#66"
  git push origin master
  ```
- [ ] **0.1** `git fetch origin --prune`. Record `git rev-parse origin/master` — expect `974539a` (or the plan commit from 0.0). This is the rollback point.
- [ ] **0.2** `gh pr list --state open --json number,title,headRefName,baseRefName,mergeable,mergeStateStatus` → confirm the 12 PRs, their real numbers, and bases. Correct the table above if the mapping differs; **do not proceed on a guessed number**.
- [ ] **0.3** For every PR: `gh pr view <n> --json mergeable,mergeStateStatus,statusCheckRollup`. Require `mergeable != CONFLICTING` and all checks passing (pending is acceptable only if it is a known-slow job). Any failing PR → **stop**, report, fix on its own branch first.
- [ ] **0.4** Check each PR's latest cubic review for findings newer than the branch tip: `gh api repos/kwanter/web-cms/pulls/<n>/reviews --jq '.[-1] | {submitted_at, commit_id, body}'`. Stale reviews (commit older than tip) are fine; a review pinned at the current tip with open findings must be resolved on the branch before merging.
- [ ] **0.5** Clean the main checkout for branch switching: confirm `git status --short` shows only `.opencode.json`, `backend/composer.lock` (and untracked `.tmp-rfh-plan/`). Then `git restore .opencode.json backend/composer.lock`. Never commit either.
- [ ] **0.6** Verify the stale branches are obsolete: for each of `fix/editor-tests-57`, `fix/plan-doc-57`, `fix/resource-hook-57` run `git log --oneline origin/master..<branch>` and `git cherry origin/master <branch>`. Record whether their work is already contained in a merged PR. **Delete only in Phase 6**, and only if contained/superseded.
- [ ] **0.7** Dry-run conflict detection for the whole set (read-only): for each branch, `git merge-tree --write-tree origin/master origin/<branch>` and note which report conflicts. Record the file list — it should match the hotspots below.

### Phase 1 — Merge the singles (#55 → #56 → #57 → #58 → #59)

Order is load-bearing: **#56 (updater-coverage) before #59 (updater-seams)** — seams extends the LOC ratchet test and coverage roster that coverage introduces, and its archived plan references `backend/phpunit-updater.xml` from coverage.

For each PR in order:
- [ ] `gh pr merge <n> --squash` (**do not** pass `--delete-branch`; cleanup happens in Phase 6 so stacked children keep their bases intact).
- [ ] Watch master CI: `gh run list --branch master --limit 4` then `gh run watch <id>` for both the backend and frontend workflows. **Do not start the next merge until master CI is green.**
- [ ] If master CI goes red after a merge: stop, diagnose on master (do not revert blindly), fix forward with a follow-up commit, and record it in the integration log at the bottom of this plan.
- [ ] After **#59**: refresh the updater path package locally and sanity-check the backend suite early:
  ```bash
  cd backend && composer install && composer update web-cms/updater --no-interaction --no-progress
  ./vendor/bin/phpstan analyse --no-progress && composer test
  ```

### Phase 2 — Wire chain (#60 → #62 → #63)

Squash-merging a parent rewrites its history into one new master commit, so each child must be **synced with master** before its own merge; otherwise the child PR's diff re-includes the parent's changes and conflicts pile up.

- [ ] **2.1** Merge #60: `gh pr merge 60 --squash`; watch master CI green.
- [ ] **2.2** Retarget #62: `gh pr edit 62 --base master`.
- [ ] **2.3** Sync #62's branch with master (the branch lives in `.kilo/worktrees/wire-envelopes`):
  ```bash
  git -C .kilo/worktrees/wire-envelopes fetch origin
  git -C .kilo/worktrees/wire-envelopes merge origin/master
  # resolve conflicts (expected: generated spec artifacts, docs/api.md, cms-types)
  git -C .kilo/worktrees/wire-envelopes push origin feature/wire-typed-envelopes-2026-09-19
  ```
  For generated artifacts, take either side — Phase 4 regenerates them from merged code. Do not hand-edit them.
- [ ] **2.4** Wait for #62's checks, then `gh pr merge 62 --squash`; watch master CI green.
- [ ] **2.5** Retarget #63: `gh pr edit 63 --base master`; sync it the same way (no worktree — check it out in the main checkout), push, wait for checks, `gh pr merge 63 --squash`, watch master CI green.

### Phase 3 — Admin UI chain (#61 → #64 → #65 → #66)

Same pattern as Phase 2 (retarget → sync with master → push → merge squash → master CI green):
- [ ] **3.1** Merge #61 (squash).
- [ ] **3.2** #64: retarget to master, sync (branch lives in `.kilo/worktrees/ui-followup`), push, merge.
- [ ] **3.3** #65: retarget, sync (check out in main), push, merge.
- [ ] **3.4** #66: retarget, sync, push, merge.

Expected conflict areas in this chain: `frontend/src/components/cms/*`, `frontend/src/hooks/*`, `frontend/src/app/cms/dashboard/**`, `frontend/src/lib/cms-admin-types.ts`, and the shared `frontend/src/test-utils/cms-page-mocks.ts` introduced by #65 (if #66 also adds test utils, keep both).

### Phase 4 — Consolidation on master (one local pass)

- [ ] **4.1** `git checkout master && git pull --ff-only` (expect all 12 squash commits).
- [ ] **4.2** Backend gates:
  ```bash
  cd backend
  composer install && composer update web-cms/updater --no-interaction --no-progress
  ./vendor/bin/pint --test
  php -d memory_limit=1G vendor/bin/phpstan analyse --no-progress
  composer test
  ```
- [ ] **4.3** Frontend gates (may run concurrently with 4.2 in a second terminal):
  ```bash
  cd frontend
  npm ci
  npm run typecheck && npm run test && npm run lint
  npm run check:client-boundary && npm run check:isr-manifest && npm run scan:secrets
  ```
- [ ] **4.4** Regenerate the API spec **once** from merged code (file-backed SQLite — `:memory:` will not work across processes):
  ```bash
  cd backend
  SPEC_DB="$(pwd)/storage/spec-integration.sqlite"; rm -f "$SPEC_DB"
  DB_CONNECTION=sqlite DB_DATABASE="$SPEC_DB" php artisan migrate --force
  DB_CONNECTION=sqlite DB_DATABASE="$SPEC_DB" php artisan scramble:export --path=storage/api-specs/openapi.json --no-interaction
  rm -f "$SPEC_DB"
  cd ../frontend && npm run sync:api-spec
  ```
- [ ] **4.5** Verify zero drift and that both sides still agree:
  ```bash
  git -C .. status --short          # spec artifacts should be unchanged, or changed only where merges lost a regen
  cd ../backend && php artisan test --filter=Contract
  cd ../frontend && npx vitest run src/lib/generated
  ```
  If artifacts changed, that is the expected single consolidation diff — review it, then commit.
- [ ] **4.6** Refresh the knowledge graph: `graphify update .` (AST-only, no API cost).
- [ ] **4.7** Commit any consolidation delta and push:
  ```bash
  git add backend/storage/api-specs/openapi.json frontend/openapi.json frontend/src/lib/generated
  git commit -m "chore(api): regenerate spec artifacts after integration"
  git push origin master
  ```
  Then watch master CI green again.

### Phase 5 — Version + tag (outward action — confirm with the user immediately before pushing the tag)

- [ ] **5.1** Bump `VERSION` to `1.15.0`; commit `chore(release): v1.15.0`; `git push origin master`.
- [ ] **5.2** **Ask the user for explicit go-ahead** (tagging triggers the release workflow and publishes artifacts), then:
  ```bash
  git tag v1.15.0 && git push origin v1.15.0
  ```
- [ ] **5.3** Watch the release: `gh run list --workflow=release.yml --limit 1` → `gh run watch <id>`. Confirm tar/zip + `.sha256` artifacts were produced.
- [ ] **5.4** If the release fails **only** on signature verification because the repo variable `UPDATER_RELEASE_SIGNING_PUBLIC_KEY` is unset, that is a known operator-only item: record it as a follow-up, do not work around it, do not weaken the check.

### Phase 6 — Cleanup (only after Phases 4 and 5 are green)

- [ ] **6.1** Detached worktrees first: for `.kilo/worktrees/trash-fix` and `.kilo/worktrees/gratis-andesaurus`, run `git log --oneline origin/master..<sha>` — if it lists commits not contained in master, **stop and report**; otherwise `git worktree remove <path>`.
- [ ] **6.2** Remove the branch worktrees: `git worktree remove .kilo/worktrees/{remediation-fix,ui-followup,updater-seams,wire-envelopes}`. Use `--force` only after `git -C <path> status --short` proves nothing unpushed.
- [ ] **6.3** Delete the 12 merged branches, local and remote:
  ```bash
  git branch -D feature/{remediation,updater-coverage,ops-hygiene,trash-semantics,updater-seams,wire-conformance,admin-ui-extraction,wire-typed-envelopes,ci-spec-export,admin-ui-followup,settings-form-hook,resource-form-hook}-2026-09-19
  git push origin --delete <same list>
  ```
- [ ] **6.4** Delete the stale `fix/editor-tests-57`, `fix/plan-doc-57`, `fix/resource-hook-57` branches **only if 0.6 proved them contained/superseded**.
- [ ] **6.5** `gh pr list --state open` → expect only third-party/dependabot PRs. `git worktree list` → expect only the main checkout.
- [ ] **6.6** Archive this plan: `ops/scripts/archive-plan.sh plan-integration-2026-09-20.md` then commit `docs: archive integration plan`.

## Acceptance Criteria

1. `master` contains all 12 workstreams as one squash commit each; `gh pr list --state open` shows none of #55–#66.
2. Backend on master: `pint --test` clean, `phpstan` clean, `composer test` fully green.
3. Frontend on master: `typecheck`, `test`, `lint`, `check:client-boundary`, `check:isr-manifest`, `scan:secrets` all green.
4. Spec artifacts regenerate with **zero** residual drift; contract tests (backend) and generated-schema tests (frontend) pass.
5. `VERSION` = `1.15.0`, tag `v1.15.0` pushed, release workflow succeeded (or its only failure is the operator-only signing variable, recorded as a follow-up).
6. Master CI (backend + frontend workflows) green at the final master SHA.
7. No merged branches, no stale worktrees, no `fix/*-57` branches remain; no `plan-*.md` left at repo root.
8. An integration log (below) records every conflict resolved and every deviation.

## Verification / Tests

| Gate | Command | Expect |
|------|---------|--------|
| Backend style | `cd backend && ./vendor/bin/pint --test` | no diffs |
| Backend static | `php -d memory_limit=1G vendor/bin/phpstan analyse --no-progress` | `[OK] No errors` |
| Backend suite | `cd backend && composer test` | all green (runs `preflight.sh` first) |
| Backend contracts | `php artisan test --filter=Contract` | all green |
| Frontend types | `cd frontend && npm run typecheck` | clean |
| Frontend suite | `npm run test` | all green (expect ≥ 528 tests) |
| Frontend lint | `npm run lint` | `No issues found` |
| Boundary/ISR/secrets | `npm run check:client-boundary && npm run check:isr-manifest && npm run scan:secrets` | all clean |
| Per-merge CI | `gh run watch <id>` on master | green after every merge |
| Release | `gh run watch <release run id>` | artifacts produced |

## Known Conflict Hotspots (resolve as stated)

| Area | Branches | Resolution |
|------|----------|------------|
| `frontend/src/lib/generated/*`, `frontend/openapi.json`, `backend/storage/api-specs/openapi.json` | #58, #60, #62, #63 | **Never hand-merge.** Take either side to get a clean merge, then regenerate once in Phase 4.4 and commit the result. |
| `.github/workflows/backend.yml` | #56, #57, #59, #63 | Keep **all** intents: updater path-package refresh step, file-backed SQLite spec export, spec-drift check. Verify no duplicate step/job ids; YAML-parse the result. |
| `backend/composer.lock` | #59 (+ any branch touching deps) | Preserve the `web-cms/updater` `extra.laravel.providers` metadata (without it `package:discover` drops the updater provider on path-repo sync). Then run `composer update web-cms/updater` and commit the refreshed lock. |
| `frontend/src/lib/cms-types.ts`, `cms-admin-types.ts`, `cms-admin/*` | #58, #61, #62, #64, #65, #66 | Union of both sides; `npm run typecheck` is the arbiter — a dropped field shows up as an error. |
| `docs/api.md` | #58, #62 | Keep both sections (envelopes **and** trash semantics). |
| `backend/tests/Unit/Updater/UpdaterLocRatchetTest.php` | #56, #59 | Keep #59's reconciled history (`12340 → 12420 → 12477 → 12513 → 12540`) and newest baseline; confirm the roster/baseline matches actual `packages/updater/src` LOC. |
| `frontend/src/components/cms/*`, `frontend/src/hooks/*` | #61, #64, #65, #66 | Prefer the later branch's version when both touched a file, then run the frontend suite; the admin-ui stack is strictly ordered. |
| `docs/INDEX.md`, `docs/archive/**`, `AGENTS.md` | most | Additive union; no duplicate entries. |

## Git

- Branch: work directly on `master` for Phases 4–6 only (post-merge consolidation, version bump, cleanup). All feature work is already on its own branch/PR.
- Commit style: conventional commits (`chore(api): …`, `chore(release): …`, `docs: …`).
- Never force-push `master`. Never commit `.opencode.json`, `backend/composer.lock` local dirt, or `.tmp-rfh-plan/`.
- **Rollback point**: `master` @ `974539a` (tag `v1.14.0`). If consolidation fails before Phase 5, `git reset --hard 974539a` locally and re-run; PR branches stay intact because Phase 6 has not run. After the tag is pushed, roll forward only (revert commits) — never rewrite tagged history.

## Delegation Strategy

| Step | Owner | Parallel batch | Why |
|------|-------|----------------|-----|
| 0.1–0.5 preflight + PR/CI audit | builder | – | Inline: sequential `gh` queries needing judgement on red PRs |
| 0.6–0.7 stale-branch + `merge-tree` conflict pre-scan | reviewer | A | Read-only analysis; runs while builder polls CI |
| Phase 1 merges (#55–#59) | builder | – | Inline: strictly ordered, each merge mutates master |
| Phase 1 early backend sanity (after #59) | tester | B | Isolated verification run; no shared state with Phase 2 prep |
| Phase 2 wire chain (#60→#62→#63) | builder | – | Inline: retarget/sync/merge is stateful and conflict-prone |
| Phase 3 admin chain (#61→#64→#65→#66) | builder | – | Inline: same; must follow Phase 2 only if conflicts touch shared files |
| Conflict resolution on generated artifacts | builder | – | Inline via a single shell script; **never split across subagents** (bulk/mechanical edits) |
| 4.2 backend gates | tester | C | Isolated long-running verification |
| 4.3 frontend gates | tester | C | Runs concurrently with 4.2 in a separate terminal |
| 4.4–4.7 spec regen + graphify + consolidation commit | builder | – | Inline: must follow both gate batches; single source of truth |
| Phase 5 version + tag | builder | – | Inline **plus explicit user confirmation** before pushing the tag (outward action) |
| Phase 6 cleanup | builder | – | Inline: destructive; only after 4 and 5 are green |
| Final review of `974539a..master` | reviewer | D | Read-only fresh-context review of the consolidated diff |

Batch A/B/C/D = steps dispatched together in one message. Dependencies: A before Phase 1 decisions; B after #59 merges; C after all merges; D after Phase 5. Rationale for keeping merges inline: every merge mutates `master` and the next step depends on that exact state, so parallel dispatch would race.

## Integration Notes

- **Merge order is load-bearing**: #56 before #59 (ratchet/roster lineage); each stack parent before its children (#60→#62→#63, #61→#64→#65→#66). The two stacks are independent of each other and of the singles.
- **Retarget-then-sync** is mandatory for every stacked child after its parent squash-merges; skipping it makes the child's diff re-include the parent's changes and produces avoidable conflicts.
- **Regenerate specs once**, at the end (Phase 4.4). Interim merges may leave the artifacts stale — that is expected and resolved by the single regeneration.
- Sibling plan files: none — all 12 workstream plans are already archived under `docs/archive/2026-09-*/`. This is the only root plan file; archive it in 6.6.
- Likely file overlaps with any future work: the generated spec artifacts, `.github/workflows/backend.yml`, and `backend/composer.lock` — treat these as integration-owned files.

## Integration Log (filled during execution)

| When (UTC) | PR / phase | Conflict or deviation | Resolution |
|------------|-----------|----------------------|------------|
| 10:45 | Phase 0 | **GitHub Actions account-wide outage** (free-plan minutes exhausted): every job fails in ~3s with zero steps, incl. docs-only pushes | Per user decision: proceeded with **local gates** instead of CI; documented below |
| ~11:00 | #57 | `backend.yml` conflict (master's "Release signer self-test" vs branch's "Ops scripts — shellcheck") | Union: kept **both** steps; YAML-validated |
| ~11:00 | #56+#59 | `UpdaterCoverageRosterTest` paid-down debt after seams merge (BackendProbe, OperationPersistence, ReconcilePhase gained test references) | Removed the 3 entries + docblock pay-down note; landed via the #57 branch so the pre-push gate ran |
| ~11:10 | #62 sync | `api-conformance.{ts,test.ts}` add/add + plan archives | Took the branch's path-based asserts + admin-stats proof; master's corrected archives |
| ~11:20 | #63 sync | `backend.yml` canonical `composer scramble:export`; stale `cms-client.ts`/`MediaFileStatsSqliteTest` copies; plan archives | Took master's versions (branch carried only stale copies); the new spec-export job kept |
| ~11:30 | #64/#65/#66 syncs | 10 / 14 / 27 add/add conflicts from stale parent-stack copies (children predate parent squash merges) | Verified each branch's own delta touches **none** of the conflicted files; took master's final versions |
| ~11:10-11:35 | #62/#63 merges | Transient GitHub "Base branch was modified" | Retried after a short wait; merged |
| 11:18 | Phase 5 | Release workflow for `v1.15.0` failed in 5s (same Actions outage) | Operator follow-up: re-run the release after billing is restored |

### Operator follow-ups (not done here)

1. **Restore GitHub Actions billing** (Settings → Billing: minutes/spending limit) → re-run the v1.15.0 release (`gh run rerun 35507472728` or delete+re-push the tag) and let master CI verify the merged state.
2. Add the repo variable `UPDATER_RELEASE_SIGNING_PUBLIC_KEY` and verify the draft-release `.sig`.
3. Pin the updater coverage floor after the first successful master CI run.
