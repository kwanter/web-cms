# Clarification Report — Editor Text Alignment & Block Repositioning

### Audit Report [Review Iteration 1]

- **Date:** 2026-09-21
- **Target Document:** `spec/spec-feature-editor-align-and-block-move.md` (Draft v1.0)
- **Analyst Persona:** TDD Clarification Analyst (`/tdd-clarify`)
- **Method:** Doubt-Driven interrogation; one question per round, heavy-lifting A/B options with recommendation.

---

## Findings & Resolutions

### Finding #1 — Multi-block selection ambiguity (REQ-007 underspecified)

- **Challenge:** "Move the top-level block containing the selection" is ambiguous when a
  text selection spans two blocks — which top-level block moves?
- **Option A (chosen):** **Anchor block** — the top-level block containing the *start*
  (anchor) of the selection moves. Deterministic, consistent with existing `$from` /
  depth-1 semantics of `duplicateWpBlock` in `wp-inline-toolbar-state.ts`.
- **Option B (rejected):** Group move of all touched top-level blocks — richer UX but
  range-aggregation logic and a murkier no-op story (REQ-006).
- **Resolution:** **User decision: A.** Group move noted as potential follow-up, out of scope.

### Finding #2 — AC-008 not automatically gated (silent-regression hole)

- **Challenge:** AC-008 (alignment survives save→reload round-trip) relied on
  "manual save/reload + existing contract suite". Contract tests pin payload *shape*,
  not `style` retention through the purifier. A future tightening of
  `CSS.AllowedProperties` in `backend/config/purifier.php` would break the feature
  with no failing test.
- **Option A (chosen):** Add one backend feature test: create admin post with
  `<p style="text-align:justify">`, re-fetch, assert the style survives the purifier.
  Uses the existing Feature-test seam (SQLite in-memory).
- **Option B (rejected):** Manual verification only.
- **Resolution:** **User decision: A.** AC-008 upgraded to CI-gated automated coverage.

### Finding #3 — Undo semantics unspecified

- **Challenge:** A move implemented as one ProseMirror transaction vs a chain of
  separate commands produces different undo behavior (1 press vs 2). No AC covered it.
- **Option A (chosen):** One move = **one undo step**; new AC — *Given a block was moved,
  When undo runs once, Then document order is exactly as before the move.* Implementation
  guidance: single `tr`.
- **Option B (rejected):** No guarantee; undo follows implementation.
- **Resolution:** **User decision: A.**

---

## Auto-Resolved / Backlog Items

- **`[Assumed / Backlog]`** Active-state highlighting of alignment buttons in the inline
  toolbar is not specified; treat as cosmetic follow-up. Does not block testability.

## Outcomes

- **User Decision Prompt outcome:** **PROCEED** (score 97/100 ≥ 80 threshold) to
  `/tdd-plan-tasks` in a new session.
- **Spec disposition:** the three resolutions above must be folded into the spec by the
  authoring agent (`/tdd-spec` revision or during `/tdd-plan-tasks` uptake):
  1. REQ-007 → anchor-block semantics,
  2. AC-008 → automated backend purifier retention test,
  3. new AC → single-undo-step guarantee.

## Readiness Score (Review Iteration 1)

| Criterion | Weight | Score | Notes |
|---|---|---|---|
| Completeness | 40% | 38 | All main features + edge cases documented; active-state cosmetic item backlog. |
| Clarity | 30% | 29 | Concrete Given/When/Then throughout; "renders" tied to explicit icon-map/dispatch. |
| Alignment | 30% | 30 | Canonical terms per `CONTEXT.md` (Editor Block); no ADR/docs contradictions. |
| **Total** | **100%** | **97** | Above the 80-point "Good Enough" threshold. No Critical Flaw Veto. |

## Domain & Decision Artifacts

- **CONTEXT.md:** no new term required this round ("Editor Block" already canonized in
  the Specification phase; "anchor block" is implementation vocabulary, not domain vocabulary).
- **ADRs:** none — no decision this round meets the triple gate.
