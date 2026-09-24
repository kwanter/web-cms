# TDD Clarification Report [Review Iteration 9]

> **Historical snapshot (as-of 2026-09-23, pre-v1.2).** This iteration was
> written while the PRD was still Draft v1.1; the checked-in PRD is now
> **Approved v1.2**, the spec and ADR-0009 are accepted, the plan was approved
> for isolated TDD, and T01–T15 are implemented. The next-step guidance below
> is a historical record, not the current gate.

<!-- markdownlint-disable -->

**Target Document:** `docs/prd/prd-pdf-viewer-overlay-navigation.md` (Draft v1.1)\
**Readiness Score:** 91/100\
**Status:** Good Enough (>= 80); user chose PROCEED on 2026-09-23

**Score Breakdown (Quality Gate Rubric):**

- **Completeness (max 40): 38** — Four viewer surfaces, publication and revocation,
  legacy PDFs, signed-preview scope, accessibility, navigation failures, and
  non-PDF/external-URL exceptions have observable acceptance scenarios.
- **Clarity & Testability (max 30): 28** — Page transitions, scroll stability,
  retained content on failure, and access through both delivery paths have
  testable outcomes; specific implementation mechanisms remain for the spec.
- **Alignment & Constraints (max 30): 25** — Vocabulary and frontend quality
  floors align with `CONTEXT.md` and `CONSTRAINTS.md`. The PRD acknowledges
  conflicts with older attachment specifications and ADR-0006/0007, which must
  be reconciled before implementation.
- **Critical Flaw Veto:** None. Existing public delivery is an acknowledged
  implementation gap, not an untestable product requirement.

---

## 1. Critical Findings (Untestable Blockers)

None. Draft v1.1 turns the decisions from review iteration 8 into testable
product outcomes. Its readiness does not imply that the existing delivery
architecture already satisfies those outcomes.

## 2. Resolved Items & Pre-Agreed Boundaries

- **Original ambiguity:** Whether a CMS-only PDF stays private when its storage
  URL or same-origin proxy URL is requested directly.
  - **Resolution & Boundary:** FEAT-007 and AC-013/019–022 require the same
    publication-based access outcome through both paths, including older PDFs,
    last-reference revocation, and file-scoped signed draft previews. Ordinary
    PDF links in published posts/pages count as references; drafts and scheduled
    content alone do not. Previously downloaded copies cannot be recalled.
  - **Target Seam:** Unauthenticated and scoped byte requests to the direct
    storage URL and `GET /api/attachment/{path}`.
- **Original ambiguity:** Whether an editor chip, attachment picker, or plain
  preview link alone satisfies four-surface viewer parity.
  - **Resolution & Boundary:** FEAT-001 and AC-010/016/017 require published
    content, signed draft preview, editor-canvas chip expansion, and Media
    Library file detail/preview. The attachment picker remains single-select.
    Editor content and unsaved changes remain intact.
  - **Target Seam:** Viewer behavior at each of the four user-facing surfaces.
- **Original ambiguity:** Whether the overlay replaces the bottom toolbar or
  changes navigation, touch, focus, and failure behavior.
  - **Resolution & Boundary:** FEAT-002–006 and AC-001–009/014/015 keep the
    toolbar and download action, share displayed-page state, enforce one
    accepted page advance, preserve focus and last rendered content on failure,
    and define touch reveal, persistence, and outside-tap dismissal.
  - **Target Seam:** Pointer, keyboard, touch, and assistive-technology
    interactions with each viewer; render-failure and boundary scenarios.
- **Original ambiguity:** Whether external PDFs or non-PDF attachments receive
  the new viewer and byte-privacy contract.
  - **Resolution & Boundary:** FEAT-001/006 and AC-011/018 limit new parity and
    byte rules to CMS-managed PDFs; other file kinds and external URLs keep
    existing behavior.
  - **Target Seam:** Existing attachment presentation and access regression
    checks alongside the new PDF scenarios.

## 3. Assumed / Auto-Resolved / Out of Scope (The 20% Tail)

- **Scenario / Question:** Multiple PDF viewers coexist on one screen.
  - **Handling:** `[Assumed / Auto-Resolved]` from iteration 8, now explicit in
    FEAT-002 and AC-015: each viewer owns its page, overlay, and error state.
- **Scenario / Question:** A page change is requested while rendering is in
  flight or the newly requested page fails.
  - **Handling:** `[Assumed / Auto-Resolved]` from iteration 8, now explicit in
    FEAT-002/003 and AC-003/014: accept at most one change, and retain the
    previous rendered page and internal scroll position on failure.
- **Scenario / Question:** Which credential or transport makes a signed preview
  readable through both byte-delivery paths without making the PDF public?
  - **Handling:** `[Assumed / Out of Scope]` for product clarification. The PRD
    fixes file-specific access and expiry outcomes; `/tdd-spec` must define the
    transport and independently verify both delivery paths.
- **Scenario / Question:** How can an unavailable navigation control retain
  keyboard focus and expose its unavailable state?
  - **Handling:** `[Assumed / Out of Scope]` for product clarification. AC-008
    fixes the observable outcome; `/tdd-spec` selects accessible semantics.

## 4. Next Steps

1. Proceed to `/tdd-spec` with PRD v1.1, this report, and iteration 8's
   recorded product decisions. The user selected **PROCEED** for this quality
   gate; the PRD file itself still says Draft and needs its author/product owner
   to record formal approval before implementation. *(Historical — PRD v1.2
   approval was recorded on 2026-09-23; the specification and plan followed.)*
2. Reconcile the existing editor and picker specifications and ADR-0006/0007
   with FEAT-001/007. The current proxy validates paths but does not authorize
   callers (`frontend/src/app/api/attachment/[...path]/route.ts:21–46`); ADR-0006
   documents direct public storage. Specify and test newly initiated requests,
   historical files, caches, and signed-preview scope without weakening the
   non-PDF access contract.
3. No new canonical domain term was agreed in this review; do not change
   `CONTEXT.md`. Evaluate a new or amended ADR only if its decision satisfies
   the project's three ADR gates. No source code or tests were changed or run
   during this clarification review.

---

> **User Decision Prompt outcome:** The document achieved a Readiness Score of
> 91/100. The user chose **PROCEED** rather than REFINE on 2026-09-23. Remaining
> implementation-design questions belong to the specification phase.
