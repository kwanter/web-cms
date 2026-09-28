---
goal: Fix the freshly-inserted tabs panel dead zone (unclickable panel content until first save)
version: 1.0
date_created: 2026-09-28
last_updated: 2026-09-28
status: "Planned"
tags: ["bug-fix", "remediation", "patch", "tdd", "tabs-block", "tiptap"]
---

# Introduction

![Status: Planned](https://img.shields.io/badge/status-Planned-orange)

When an author inserts a tabs block (or adds a panel via `+`) in the post/page
editor, `div.wp-tabs__panel-content` cannot be clicked or typed into. The panel
becomes accessible only after the post/page is saved and reopened.

**Root cause (diagnosed 2026-09-28):** `insertTabsBlock` and `addTabPanel` in
`frontend/src/components/cms/wp-editor/wp-tabs-node.ts` create `wpTabPanel`
nodes with **zero children** (schema `content: "block*"` permits it). ProseMirror
has no textblock inside the panel to anchor the caret, so the `contentDOM` is a
dead zone. After save + reload the panel works because `renderHTML` serializes
blank panels as `<p><br /></p>` (purifier-proof placeholder) and
`WpTabsInvariants.onBeforeCreate` collapses that to an empty `<p>` — the parsed
panel ends up with one empty paragraph. The insert path and the parse path
produce different structures; only the parse path is editable.

**Fix strategy:** seed one default empty paragraph in both panel factories so a
freshly inserted panel is structurally identical to a post-round-trip panel.
Two-line change, no schema change, no serializer change.

## 1. Requirements & Constraints (Fix Constraints)

- **REQ-001**: A `wpTabPanel` created by `insertTabsBlock` MUST contain at least
  one textblock child (default: an empty `paragraph`) so the caret can enter it
  immediately.
- **REQ-002**: A `wpTabPanel` created by `addTabPanel` MUST contain the same
  default textblock child.
- **CON-001**: Serialization behavior MUST NOT change — a panel holding one
  empty paragraph still satisfies `isBlankPanel` and serializes as
  `<p><br /></p>` (purifier round-trip of bugfix v1.1 stays intact).
- **CON-002**: No schema change (`content: "block*"` stays) and no change to
  `WpTabsInvariants` (clamp / nested-group / break-collapse logic untouched).
- **CON-003**: The CSS placeholder hint ("Ketik isi tab…",
  `globals.css` trailingBreak selector) is expected to now also appear on
  fresh insert — no CSS edits required or allowed in this fix.
- **CON-004**: Floor-Guard — zero assertion deletions, zero test skips, zero
  suppressions.

## 2. Implementation Steps (Prove-It Sequence)

> **⚠️ EXECUTION DIRECTIVE FOR AI AGENTS (`/tdd-write-code`):**
> You MUST execute this plan phase by phase. You MUST run the specific
> testing/verification task at the end of each phase. After a phase is tested,
> you **MUST STOP AND WAIT** for the user's explicit approval before proceeding
> to the next phase.

### Implementation Phase 1: Test Writing (Prove-It Regression Test)

- **GOAL-001:** Write automated tests that reproduce the dead zone at the
  public command seam and fail against current code.

| Task     | Description                                                                                                        | Ref ID  | Completed | Date |
| -------- | ------------------------------------------------------------------------------------------------------------------ | ------- | --------- | ---- |
| TASK-001 | In `frontend/src/components/cms/wp-editor/wp-tabs-node.test.ts` add test: run `editor.commands.insertTabsBlock()`, collect all `wpTabPanel` descendants, assert `panels.length >= 2` and every panel has `childCount >= 1` with `firstChild.isTextblock === true`. | REQ-001 |    [ ]    |      |
| TASK-002 | In the same file add test: `insertTabsBlock()` then locate the group pos (`doc.descendants` on `wpTabs`) and run `editor.commands.addTabPanel(groupPos)`; assert the new last panel also has a textblock child. | REQ-002 |    [ ]    |      |
| TASK-003 | **VERIFY**: `cd frontend && npx vitest run src/components/cms/wp-editor/wp-tabs-node.test.ts` — the two new tests MUST FAIL (RED) because `childCount === 0`; all pre-existing tests stay green. Capture the failing output as evidence. | -       |    [ ]    |      |
| TASK-004 | **APPROVAL**: 🛑 Wait for explicit user confirmation to proceed to Phase 2                                           | -       |    [ ]    |      |

### Implementation Phase 2: Minimal Root Cause Remediation

- **GOAL-002:** Make the insert path produce the same structure as the parse
  path, without touching schema, invariants, serializer, or CSS.

| Task     | Description                                                                                                        | Ref ID  | Completed | Date |
| -------- | ------------------------------------------------------------------------------------------------------------------ | ------- | --------- | ---- |
| TASK-005 | `frontend/src/components/cms/wp-editor/wp-tabs-node.ts` — in `insertTabsBlock` (lines ~127-134), change the panel factory to seed a default paragraph: `state.schema.nodes.wpTabPanel.create({ title }, state.schema.nodes.paragraph.create())`. | REQ-001, CON-001 |    [ ]    |      |
| TASK-006 | Same file, `addTabPanel` (lines ~135-145): pass `state.schema.nodes.paragraph.create()` as the content argument of `wpTabPanel.create`. | REQ-002, CON-001 |    [ ]    |      |
| TASK-007 | Same file, correct the now-false comment above `content: "block*"` (lines ~196-199): a freshly inserted panel starts with one empty paragraph seeded by the panel factories (insert path mirrors the parse path); panel counts remain guarded on the wrapper. | CON-002 |    [ ]    |      |
| TASK-008 | **VERIFY**: `npx vitest run src/components/cms/wp-editor/wp-tabs-node.test.ts` — new tests PASS (GREEN), all pre-existing tests PASS; then `npm run typecheck && npm run lint`; then `cd backend && php artisan test --filter=PurifierTabsBlockTest` (round-trip guard stays green). | CON-001, CON-004 |    [ ]    |      |
| TASK-009 | **APPROVAL**: 🛑 Wait for explicit user confirmation (and commit decision) before closing                            | -       |    [ ]    |      |

## 3. Rollback Strategy

- **RBCK-001**: Single commit revert (`git revert <sha>`) — the fix has no data
  coupling, no migration, and no stored-markup change.
- **RBCK-002**: If only the tests were committed and the fix must be abandoned,
  delete the two RED tests in the same revert; never leave failing tests on
  `master`.

## 4. Dependencies

- **DEP-001**: None. No new packages; uses only `state.schema.nodes.paragraph`
  already available in command scope.

## 5. Files Affected

- **FILE-001**: `frontend/src/components/cms/wp-editor/wp-tabs-node.ts` — panel
  factories in `insertTabsBlock` / `addTabPanel` + comment correction (3 small
  edits).
- **FILE-002**: `frontend/src/components/cms/wp-editor/wp-tabs-node.test.ts` —
  two new regression tests.

## 6. Testing Strategy & Edge Cases

- **TEST-001**: Command-seam regression (Phase 1 tests) pins the invariant
  "every created panel contains a textblock" — the exact class of bug is
  prevented from recurring.
- **TEST-002**: Round-trip idempotence is already covered by existing tests
  (blank panel → `<p><br /></p>` → collapsed empty paragraph); Phase 2 VERIFY
  re-runs them plus `PurifierTabsBlockTest` cross-stack guard.
- **EDGE-001**: `removeTabPanel` / `moveTabPanel` / 8-panel clamp operate on
  wrapper children and are agnostic to panel content — unaffected.
- **EDGE-002**: Legacy unsaved sessions with 0-child panels (pre-fix) exist
  only in browser memory; any saved or parsed content acquires the paragraph
  via the parse path, so no migration of stored markup is needed.
- **EDGE-003**: CSS placeholder hint now also shows immediately on insert
  (trailingBreak selector matches the seeded empty paragraph) — intended UX
  improvement, asserted only implicitly via existing contract tests.

## 7. Risks & Assumptions

- **RISK-001** (low): Any code assuming a fresh panel has zero children. None
  found — `isBlankPanel`, `isBlankInline`, and the NodeView treat "empty" as
  "empty paragraph or none" symmetrically.
- **RISK-002** (low): NodeViewContent rendering nuances for the seeded
  paragraph. Mitigated by the 13 existing wp-tabs tests plus the two new ones.
- **ASSUMPTION-001**: `state.schema.nodes.paragraph` is registered in every
  editor instance that can run these commands (true — StarterSet paragraph is a
  hard dependency of the canvas extension set).
