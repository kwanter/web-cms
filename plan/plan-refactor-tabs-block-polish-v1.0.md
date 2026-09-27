---
goal: Polish pass for the three review nits from the tabs-block bugfix review (57c14ebe...HEAD)
version: 1.0
date_created: 2026-09-27
last_updated: 2026-09-27
status: "Planned"
tags: ["refactor", "polish", "clean-code", "tdd", "tabs-block"]
---

# Refactoring Plan: Tabs Block Review Polish (3 nits)

## 1. Traceability: Requirements & Constraints

- **REQ-001 (STD-nit-1)**: Remove the dangling document reference in the
  invariant-ordering comment: `wp-tabs-node.ts` cites "(RISK-106 ordering)" but
  plan v1.1 risks end at RISK-104 (the ordering constraint originates from
  plan v1.0 RISK-006). Cite the correct source or drop the reference.
- **REQ-002 (SPEC-nit-2)**: The `:has(> p:only-child:empty)` selector in
  `globals.css` never matches in the editor (ProseMirror renders empty
  textblocks as `<p><br class="ProseMirror-trailingBreak"></p>`, so `:empty`
  cannot match). Either delete the dead selector or document why it is kept as
  a fallback — no silent dead code.
- **REQ-003 (SPEC-nit-3)**: `PurifierTabsBlockTest` asserts only the prefix
  `data-tabs` of the wrapper marker. Pin the full serialized marker
  (`data-tabs=""`) so a purifier edit that normalizes/drops the empty attribute
  value fails CI.
- **CON-001**: No behavior change — this is comment/CSS-selector/test-assertion
  polish only. All suites must stay green with zero assertion deletions
  (Floor-Guard).
- **CON-002**: Scope limited to the three files below; nothing else.

## 2. Implementation Steps

> [!IMPORTANT]
> Execute phase by phase through strict TDD where applicable (REQ-003 is the
> only behavioral assertion; it must be strengthened first and shown to pass
> against current code — it is a pin, not a RED). After the phase, **STOP AND
> WAIT** for user approval before any further work.

### Implementation Phase 1: Nit Remediation

- **GOAL-001:** Apply the three minimal fixes and prove zero regressions.

| Task ID  | Description (Exact File Paths & Steps)                                                                                             | Ref ID  | Completed | Date |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------- | :-------: | :--: |
| TASK-101 | `frontend/src/components/cms/wp-editor/wp-tabs-node.ts` — in the `WpTabsInvariants.onBeforeCreate` normalization comment, replace "(RISK-106 ordering)" with an accurate citation (plan v1.0 RISK-006 / plan v1.1 TASK-104) or drop the parenthetical entirely. | REQ-001 |    [x]    | 2026-09-27 |
| TASK-102 | `frontend/src/app/globals.css` — for the `.wp-tabs__panel-content` placeholder rule: remove the `:has(> p:only-child:empty)` selector **or** keep it with a one-line comment stating it is a deliberate fallback for DOM states without `br.ProseMirror-trailingBreak` (choose remove if no such render path exists). | REQ-002 |    [x]    | 2026-09-27 |
| TASK-103 | `backend/tests/Feature/PurifierTabsBlockTest.php` — strengthen `test_fresh_editor_serialization_with_blank_panel_placeholders_survives` to assert the full marker `data-tabs=""` (exact serialized shape), keeping all existing assertions intact. | REQ-003 |    [x]    | 2026-09-27 |
| TASK-10X | **VERIFY**: `cd frontend && npx vitest run src/components/cms/wp-editor/wp-tabs-node.test.ts src/app/globals.css.contract.test.ts` + `npm run typecheck && npm run lint`; `cd backend && php artisan test --filter=PurifierTabsBlockTest && ./vendor/bin/pint --test && ./vendor/bin/phpstan analyse --no-progress --memory-limit=1G`. All green, zero skips added. | -       |    [x]    | 2026-09-27 |
| TASK-10Y | **APPROVAL**: 🛑 Wait for explicit user confirmation before commit.       | -       |    [x]    | 2026-09-27 |

## 3. Structural Remedies & Alternatives

- **ALT-001 (REQ-002):** Deleting the dead selector is preferred (Ponytail:
  no unjustified code). Keeping it with a comment is acceptable only if a real
  render path produces `<p></p>` without a trailingBreak (verify in
  `wp-tabs-node-view.tsx` / ProseMirror DOM behavior before choosing).

## 4. Files Affected

- **FILE-001**: `frontend/src/components/cms/wp-editor/wp-tabs-node.ts` (comment only).
- **FILE-002**: `frontend/src/app/globals.css` (selector/comment only).
- **FILE-003**: `backend/tests/Feature/PurifierTabsBlockTest.php` (assertion strengthening only).

## 5. Rollback / Recovery Plan

- **RBCK-001**: `git revert` the single polish commit — all three edits are
  cosmetic/pinning; no behavioral coupling.
