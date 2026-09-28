---
goal: Remediate the two REQUIRED review findings (uncommitted REQ-007 network guard; REQ-008 copy-contract mismatch) plus low-cost polish for the PDF Viewer Toggle
version: 1.0
date_created: 2026-09-25
last_updated: 2026-09-25
status: Completed
tags: ["refactor", "clean-code", "test-efficacy", "tdd"]
upstream_review: in-session Axis A/B review of feature/pdf-viewer-toggle (c04829b2...HEAD)
upstream_spec: /spec/spec-feature-pdf-viewer-toggle.md
target_executor: /tdd-write-code
---

# Refactoring & Remediation Plan: PDF Viewer Toggle (post-review)

## 1. Traceability: Requirements & Constraints

- **REQ-001**: Pin REQ-007 (no pdf.js import / no worker request on card-only
  pages) in the committed CI suite — today it is evidenced only by the
  uncommitted in-session browser run. (Review: SPEC-01)
- **REQ-002**: Make the shipped UI copy and the spec agree — either amend the
  spec's English example to the shipped Indonesian convention, or change the
  copy. Decision gate for the user. (Review: SPEC-02)
- **PRN-001**: Collapse the duplicated is-PDF heuristic into one canonical
  helper (Fowler Duplicated Code). (Review: STD-01)
- **PRN-002**: Extract the nested-ternary override mapping into a named,
  unit-covered function. (Review: STD-02)
- **TEST-001**: Widen the "media blocks unaffected" guard to audio and generic
  document rows (AC-010 names all three). (Review: SPEC-03)
- **CON-001**: No new dependencies (browser-driver harness stays out of scope
  until separately decided). (Review: SPEC-01 remedy constraint)

## 2. Implementation Steps

> **⚠️ EXECUTION DIRECTIVE FOR AI AGENTS (`/tdd-write-code`):**
> Execute phase by phase with strict TDD. After each phase, **STOP AND WAIT**
> for user approval.

### Implementation Phase 1: REQUIRED Remediation (CI-pinned worker guard + copy contract)

- **GOAL-001:** REQ-007 asserted by committed tests; REQ-008 copy contract
  reconciled with the shipped UI.

| Task ID  | Description (Exact File Paths & TDD Steps) | Ref ID   | Completed | Date |
| -------- | ------------------------------------------ | -------- | :-------: | :--: |
| TASK-101 | **GUARD (teeth-checked):** In `frontend/src/lib/attachment.test.ts`, add: "does not import pdf.js when the document toggle is off (REQ-007)" — upgrade a PDF block with `{ pdfViewerEnabled: false }`, assert `pdfModuleLoadedMock` and `getDocumentMock` were NOT called. Then prove the test has teeth: temporarily force `resolvePdfPresentation` to always `"viewer"` in a scratch patch, confirm this test FAILS, revert. | REQ-001 | [x] | 2026-09-25 |
| TASK-102 | **GUARD:** In `frontend/src/components/public/pdf-toggle-screens.test.tsx`, mirror the guard at the screen seam: render `NewsDetailScreen` with `pdfViewerEnabled: false` and a PDF block, assert `pdfModuleLoadedMock` not called (screens must not even reach the lazy import). | REQ-001 | [x] | 2026-09-25 |
| TASK-103 | **DECISION (user):** REQ-008 copy contract — (a) amend `spec/spec-feature-pdf-viewer-toggle.md` §3.3 REQ-008 to the shipped Indonesian convention (product term "PDF Viewer" + Indonesian helper copy; recommend this — the entire editor sidebar is Indonesian), or (b) change `pdf-viewer-panel.tsx` + `block-settings.tsx` copy to the spec's English example. Route (a) via `/tdd-spec` doc touch-up, (b) via this plan's executor. | REQ-002 | [x] | 2026-09-25 |
| TASK-104 | **VERIFY:** `cd frontend && npx vitest run src/lib/attachment.test.ts src/components/public/pdf-toggle-screens.test.tsx && npm run typecheck && npm run lint`; commit `test(public): pin worker absence for card-only pages in CI (REQ-007)` (+ spec/copy change commit as decided in TASK-103). | - | [x] | 2026-09-25 |
| TASK-105 | **APPROVAL**: 🛑 Wait for explicit user confirmation to proceed to Phase 2 | - | [x] | 2026-09-25 |

### Implementation Phase 2: Optional Polish (NIT/OPTIONAL batch — may be deferred)

- **GOAL-002:** Remove duplication and widen guards at negligible risk.

| Task ID  | Description (Exact File Paths & TDD Steps) | Ref ID   | Completed | Date |
| -------- | ------------------------------------------ | -------- | :-------: | :--: |
| TASK-201 | **Step 1 (RED):** In `frontend/src/lib/attachment.test.ts`, add unit rows for a canonical `isPdfAttachment({ mimeType, name })` helper (mime match, .pdf/.PDF extension, non-pdf). | PRN-001 | [x] | 2026-09-25 |
| TASK-202 | **Step 2 (GREEN):** Export `isPdfAttachment` from `frontend/src/lib/attachment.ts`; refactor the pathname check in `parseAttachmentBlock` and `frontend/src/components/cms/wp-editor/sidebar/block-settings.tsx:28` to use it. | PRN-001 | [x] | 2026-09-25 |
| TASK-203 | Extract `pdfEmbedToOverride(value: unknown)` next to the helper; use it in `block-settings.tsx:91`; add a 3-row unit test in `block-settings.test.tsx`. | PRN-002 | [x] | 2026-09-25 |
| TASK-204 | Add audio-mime and generic-document rows to the "leaves media blocks unaffected" test in `attachment.test.ts` (AC-010). | TEST-001 | [x] | 2026-09-25 |
| TASK-205 | Move `Post::$attributes` declaration above `booted()` in `backend/app/Models/Post.php` (property grouping convention). | STD-03 | [x] | 2026-09-25 |
| TASK-206 | **VERIFY:** `cd frontend && npm run test && npm run typecheck && npm run lint && cd ../backend && ./vendor/bin/pint --test && ./vendor/bin/phpstan analyse --no-progress --memory-limit=1G`; commit `refactor(editor): canonical pdf-kind helper and override mapping (post-review polish)`. | - | [x] | 2026-09-25 |
| TASK-207 | **APPROVAL**: 🛑 Wait for explicit user confirmation | - | [x] | 2026-09-25 |

## 3. Structural Remedies & Alternatives

- **ALT-001 (SPEC-01):** A committed Playwright/CDP `.mjs` harness was the
  plan's original T9 artifact, but the repo has no browser-driver dependency;
  adding one is a separate dependency decision. The vitest import-guard
  (TASK-101/102) pins the same invariant (zero pdf.js load ⇒ zero worker
  requests) inside CI without new deps. The live-browser run remains recorded
  in the session memory as acceptance evidence.
- **ALT-002 (SPEC-02):** Changing the UI copy to English was rejected as the
  default because the entire wp-editor sidebar is Indonesian; the reviewer and
  executor flagged the mismatch, and TASK-103 makes it an explicit product
  decision rather than a silent one.
- **Deferred (accepted, no task):** STD-04 request coercion duplication
  (pre-existing file convention), STD-05 stale-pos guard (matches adjacent
  moveBlock/focusBlock convention), STD-06 model-vs-table in backfill
  (one-time migration, no scopes today), SPEC-04 duplication toggle reset
  (needs product intent confirmation), SPEC-06 single-quoted markers (no
  producer emits them).

## 4. Files Affected

- **FILE-001:** `frontend/src/lib/attachment.test.ts` (worker-absence guards, media rows, helper tests)
- **FILE-002:** `frontend/src/components/public/pdf-toggle-screens.test.tsx` (screen-seam guard)
- **FILE-003:** `frontend/src/lib/attachment.ts` (canonical `isPdfAttachment`, optional)
- **FILE-004:** `frontend/src/components/cms/wp-editor/sidebar/block-settings.tsx` (+test) (mapping extraction, optional)
- **FILE-005:** `backend/app/Models/Post.php` (property placement, optional)
- **FILE-006:** `spec/spec-feature-pdf-viewer-toggle.md` OR `pdf-viewer-panel.tsx` + `block-settings.tsx` (TASK-103, exactly one)

## 5. Rollback / Recovery Plan

- **RBCK-001:** Phase 1 adds tests + at most copy strings; `git revert` of the
  commit(s) restores the prior state with zero production-logic impact.
- **RBCK-002:** Phase 2 refactors are behavior-neutral; revert per commit. The
  canonical-helper extraction is guarded by the new unit rows.
