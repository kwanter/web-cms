# Plan: Architecture Round 10 — codegen, process guard, SIPP fixtures (2026-08-16)

> EXECUTED 2026-08-16. T1 ✅ (ops/scripts/archive-plan.sh, dogfooded —
> auditor caught dead duplicate-guard pathspec, fixed to docs/archive/*/).
> T2 DEFERRED with evidence: the Scramble spec is not a viable codegen
> source — 5 public endpoints have schema {} (posts, post, page, gallery,
> jadwal-sidang → typed unknown), /public/search spec contradicts the wire
> (string[] maxItems 0 vs ApiSearchResult objects), PostResource primitives
> collapse to string (id: string vs wire number). Generating now would
> DOWNGRADE precision vs the 109 hand types. Prerequisite for retry: spec
> repair pass on the 5 empty + 1 wrong public schemas (round-11 candidate).
> T3 ✅ verified-no-gap: fixtures at backend/tests/Fixtures/Sipp/ (2 HTML
> files + README), 12 parser tests in SippSyncServiceParsePageTest +
> IntegrationSyncTest. T5 ✅: ops docs already covered (UPDATE-SYSTEM.md:84
> UPDATER_ENABLED=true prod); real gap found instead — 3 transport tier
> cases added (empty runtime secret, unset/empty build secret + build-v1,
> selector case-sensitivity vs whitespace-trim), 24/24 + suite 391. T4
> (media PR2/PR3) not reached — remains optional.

Source: post-round-9 audit, findings 1-6. Scope deliberately small: the last
big lever (codegen) plus two cheap risk removers.

## Tasks

### Task 1 — Plan-archive process guard (15 min) — stops the own-goal
Rounds 7/8/9 each left a duplicate tracked plan at root (archive adds new
path, forgets to stage the deletion). Fix the process, not just the tree:
- Add ops/scripts/archive-plan.sh: takes a plan filename, verifies it is a
  root plan-*.md, git mv to docs/archive/YYYY-MM-DD/ (dir auto-created),
  stages BOTH the move and the deletion, prints reminder to commit.
- Replace manual mv+add in future rounds with this script.
- Optional (only if .githooks already has pre-push): one guard line failing
  push when a root plan-*.md also exists under docs/archive/. Skip if hook
  not already active — not worth wiring hooks for this alone.
- Gate: run script on a dummy plan, verify git status shows R (rename),
  no ?? and no D left, then revert the dummy.

### Task 2 — cms-types codegen from OpenAPI (half day) — the last big lever
Deferred since round 7. 1,182 hand-maintained LOC (cms-types.ts +
cms-admin-types.ts) mirroring Laravel responses, pinned by contract tests.
- Step 0 (explore, 30 min): inventory the delta. Diff the generated-types
  shape (openapi-typescript against backend/storage/api-specs/openapi.json)
  vs the hand-maintained files. Decide mapping strategy:
  A) full replacement (generated types become source of truth, hand files
     become re-exports with renamed aliases), or
  B) partial (generate, then hand-write a thin alias layer preserving the
  exact export names mappers import today).
  Default B — zero call-site churn, still kills hand-maintenance.
- Step 1: add openapi-typescript as frontend devDependency (bun).
- Step 2: script frontend/scripts/gen-api-types.ts (or .mjs): reads the spec,
  writes frontend/src/lib/api-types-generated.ts. npm script gen:api-types.
- Step 3: cms-types.ts / cms-admin-types.ts become re-export + alias layer
  over generated types. Existing import sites untouched.
- Step 4: wire drift gate into frontend CI: regenerate + git diff --exit-code
  (mirrors backend spec-drift step). Backend scramble:export stays the source.
- Step 5: contract tests must pass UNCHANGED — they pin wire shapes, the
  alias layer must satisfy them. If a contract test fails, the alias is
  wrong, not the test.
- Risk: Scramble spec may be loose in places the hand types are precise
  (e.g. results.items string). Where generated is wider than hand types,
  keep the hand narrowing in the alias layer with a comment.
- Gate: bun run typecheck, bun run test, bun run build:validation,
  backend contract tests, CI both legs.

### Task 3 — SIPP parser fixture coverage (verify, then maybe fix) (1h)
SippHtmlParser scrapes upstream court HTML; markup changes break sync
silently. First VERIFY, don't assume:
- grep backend/tests for SippHtmlParser/Sipp*Parser coverage and any
  committed sample HTML under fixtures/.
- If covered by fixtures: close task, note where.
- If NOT: add fixtures/sipp/sample-list.html + sample-stats.html (real
  anonymized samples from the last sync), parser tests asserting extracted
  rows against them.

### Task 4 — Media actions PR2/PR3 (optional, do only if time permits) (1h)
- PR2 MediaReplaceAction: move replace() (38 lines) verbatim; service
  delegates. Tests: MediaFileReplaceDataLossTest + ReplaceAuthz must pass.
- PR3 MediaTrashAction: trash()/restore()/emptyTrash() cluster (~55 lines).
  Tests: MediaFileEnhancedApiTest + PurgeExpiredTrashTest.
- Stop after PR3 — remaining bulk methods stay in the service.

### Task 5 — Ops checklist notes (10 min, docs only)
- ops/UPDATE-SYSTEM.md or ops/ENVIRONMENT.md: prod requires explicit
  UPDATER_ENABLED=true (example defaults false); prod Sentry DSN entry
  already documented round-9 — cross-link.
- cms-transport two-secret-tier: verify test table covers runtime vs
  build-v1 selection; add cases only if gaps found (grep first).

## Order
1 → 3 → 2 → 5 → 4(optional). Task 2 is the only multi-hour item.

## Gates
- Per-task gates above. Final: backend composer test, frontend suite +
  typecheck + build:validation, CI both legs, plan archived via Task-1
  script (dogfood it).

## Delegation
- explore: Task 2 Step 0 inventory + Task 3 coverage grep (parallel, first).
- implementer: me.
- auditor: pre-push diff review (focus: Task 2 alias layer correctness,
  no wire-shape drift).

## Out of scope
- Updater internals (sealed). WordPress importer (kept, gated).
- Refactoring cms-transport.ts for size (essential complexity).
- Media bulk-method splits beyond PR3.