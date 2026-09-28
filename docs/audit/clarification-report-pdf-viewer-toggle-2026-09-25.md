# 🔍 TDD Clarification Report [Review Iteration 1]
<!-- markdownlint-disable -->
**Target Document:** `spec/spec-feature-pdf-viewer-toggle.md`
**Readiness Score:** 92/100
**Status:** Good Enough (>= 80)

**Score Breakdown (Quality Gate Rubric):**
- **Completeness (max 40):** 37 - REQ-001..009, AC-001..010, seam matrix, and
  mocking boundaries all present with error states (renderer failure paths,
  hostile backfill content, purifier contingency). Deductions: mapper/barrel
  seam unnamed, unknown attribute values unpinned, backfill split/atomicity
  unspecified (all mechanical, listed in Next Steps).
- **Clarity & Testability (max 30):** 27 - Resolver precedence is deterministic
  pseudocode; AC-002 observable via network assertion (no pdf.js/worker
  request). Deductions: "small toggle panel" subjective, "chunked" size
  unspecified, E2E viewport wording loose.
- **Alignment & Constraints (max 30):** 28 - Terms follow CONTEXT.md
  conventions; ADR-0006/0009 cross-references correct; supersede link to
  CON-002 explicit; presentation-only stance strengthens ADR-0009 alignment.
  Deductions: glossary additions deferred (CONTEXT.md has uncommitted edits
  from another session), importer clause imprecise.
- **Critical Flaw Veto:** None - both decision-grade findings were resolved by
  explicit user decisions (DEC-1, DEC-2 below).

---

## 1. 🚨 Critical Findings (Untestable Blockers)

None. Both decision-grade findings from Iteration 1 were resolved during this
session by explicit user decisions and are recorded in Section 2.

## 2. 🧩 Resolved Items & Pre-Agreed Boundaries

- **Finding A - Backfill execution gate (spec §1.2 WARNING assumption):**
  "A one-time, idempotent backfill strips redundant ` data-pdf-embed=\"1\"`
  from persisted `posts.content`."
  - **Resolution & Boundary:** **DEC-1 (user decision: Option A).** The
    backfill ships as part of the release migration and runs automatically via
    the existing cPanel deploy step (`php artisan migrate --force`,
    `ops/CPANEL_DEPLOYMENT.md:278`), consistent with the
    `2026_08_12_000002_backfill_taxonomy_from_post_json` precedent. No manual
    ops gate. Rationale accepted: the renderer provably ignores the attribute
    today, the backfill is idempotent and CI-tested against hostile content.
  - **Target Seam:** Backend migration feature test (SQLite): idempotent
    double-run, hostile-content fixtures (marker string inside link text,
    `"0"` values preserved, non-attachment divs untouched).

- **Finding B - Semantics of "disable" (spec SEC-001):**
  "The Toggle and the Override are presentation-only."
  - **Resolution & Boundary:** **DEC-2 (user decision: Option A).**
    Presentation-only is confirmed as the product semantic: disabling renders
    the download card with a working link; byte access stays governed by
    ADR-0009 published-reference/signed-preview grants. Privacy interpretation
    is explicitly rejected; any future byte-restriction need requires a new
    spec + ADR (per-post byte grants), out of this feature's scope.
  - **Target Seam:** Frontend component + backend contract tests: download
    link resolves to the identical URL in every presentation branch; negative
    assertion that the flag/attribute is never consulted by the authorization
    path.

- **Codebase verifications (facts, not questions):**
  - Preview seam valid: `frontend/src/app/(public)/preview/posts/[id]/page.tsx`
    renders `NewsDetailScreen` via `mapPostDetailScreenData(payload)` (AC-006
    holds if the flag survives the payload and mapper).
  - Deploy auto-runs migrations (`ops/CPANEL_DEPLOYMENT.md:278`) - input to
    DEC-1.
  - Renderer ignores `data-pdf-embed` today; TipTap node defaults `pdfEmbed`
    to `"1"` and resurrects absence; HTMLPurifier already allowlists the
    attribute on `div`.

## 3. ⚠️ Assumed / Auto-Resolved / Out of Scope (The 20% Tail)

- **Scenario:** Unknown attribute values (`"true"`, `"2"`, empty string).
  - **Handling:** `[Assumed / Auto-Resolved]` - resolver treats any value
    other than exactly `"0"`/`"1"` as inherit (document flag decides);
    table-driven unit rows added.
- **Scenario:** MySQL DDL auto-commit could strand a half-applied single
  migration containing column + backfill.
  - **Handling:** `[Assumed / Auto-Resolved]` - split into two migrations:
    (1) `pdf_viewer_enabled` column DDL, (2) chunked content backfill;
    idempotent re-run completes remaining rows.
- **Scenario:** Admin save payloads that omit `pdf_viewer_enabled` (older
  clients).
  - **Handling:** `[Assumed / Auto-Resolved]` - mirror the `sync_to_gallery`
    `has()` prepare pattern; omitted field leaves the DB default (`true`)
    intact.
- **Scenario:** REQ-005 "any server-side producer" clause vs the gated
  WordPress importer.
  - **Handling:** `[Assumed / Auto-Resolved]` - imported WP content carries no
    `data-pdf-embed`, so it inherits naturally; no importer code change; spec
    wording tightened during remediation.
- **Scenario:** Two admins concurrently editing toggle vs overrides.
  - **Handling:** `[Assumed / Out of Scope]` - existing last-write-wins
    whole-document save model is unchanged by this feature.
- **Scenario:** RSS presentation, global site setting, editor preview chip,
  Media Library `FilePreview`.
  - **Handling:** `[Assumed / Out of Scope]` - already excluded by spec §1.1.

## 4. 📝 Next Steps

- Author remediation (quick `/tdd-spec` touch-up, not this session): encode
  DEC-1 and DEC-2 into spec frontmatter/§1.2; pin unknown-value resolver
  behavior; name `lib/cms-mappers.ts` + `public-pages` barrel in frontend
  targets; specify the two-migration backfill split; tighten "small panel" and
  "chunked" phrasing.
- Then proceed to `/tdd-plan-tasks` for tracer-bullet implementation planning.
- If canonical terms are confirmed during implementation, add **PDF Viewer
  Toggle** and **PDF Embed Override** to `CONTEXT.md` (coordinate with the
  session holding uncommitted `CONTEXT.md` edits first).
- No ADR required: DEC-1/DEC-2 are reversible and fully recorded here and in
  the spec.

---
> **User Decision Prompt:** The document has achieved a Readiness Score of
> 92/100. It is testable and viable. Do you want to **PROCEED** to the next
> phase, or do you want to **REFINE** and clarify further?
> **Outcome:** User chose REFINE at Iteration 1; both decision-grade findings
> (A, B) were subsequently resolved by explicit user decisions. Grilling
> exhausted - no unresolved findings remain. Report finalized.
