# 🔍 TDD Clarification Report [Review Iteration 3]
<!-- markdownlint-disable -->
**Target Document:** `plan/plan-refactor-pdf-viewer-toggle-v1.1.md`
**Readiness Score:** 94/100
**Status:** Good Enough (>= 80)

**Score Breakdown (Quality Gate Rubric):**
- **Completeness (max 40):** 39 - All three review-driven requirements (backfill completeness, deploy-skew mapper defaults, OpenAPI sync) carry RED/GREEN seams; the only residual openness is the order-independent SQL shape, which is executor territory by design.
- **Clarity & Testability (max 30):** 30 - The dry-run count is fully pinned: helper name/shape, invocation pattern, and deploy-log semantics are concrete and RED-testable (count returns eligible rows, logs once pre-mutation, zero on re-run).
- **Alignment & Constraints (max 30):** 25 - DEC-1 preserved verbatim (no manual gate); CON-001/CON-002 respected (no new deps, already-applied migration immutable). Alignment withheld points only because upstream spec/CONTEXT artifacts are intentionally untouched (Option A requires no spec edit).
- **Critical Flaw Veto:** None

---

## 1. 🚨 Critical Findings (Untestable Blockers)

None.

## 2. 🧩 Resolved Items & Pre-Agreed Boundaries

- **Original Ambiguity:** "REQ-006 ... with a dry-run count" vs DEC-1's automatic migration with no manual gate (TASK-101 gate in plan v1.1).
  - **Resolution & Boundary:** **DEC-A1 (user decision, 2026-09-26, Option A).** Preserve the dry-run-count requirement. The corrective backfill ships with a read-only reporting seam; migration execution stays automatic and non-interactive per DEC-1; no operational gate is introduced; DEC-1 is not treated as superseding the count requirement. No spec edit required.
  - **Target Seam:** Unit/Feature: `PdfEmbedBackfillMigrationTest` (backend, SQLite) — new regression rows plus count-seam assertions.
- **Original Ambiguity:** "a static count helper on the migration class or an equivalent query the release tooling can invoke" (seam shape).
  - **Resolution & Boundary:** **DEC-A2 (user decision, 2026-09-26, Option A).** Seam is a count helper on the corrective migration class itself (e.g. `eligibleCount(): int`), invoked through the required migration instance exactly like the existing backfill test pattern (`require database_path(...)` then call). No separate artisan command or CLI surface.
  - **Target Seam:** Unit/Feature: count helper on the corrective migration class, exercised via `require database_path(...)`.
- **Original Ambiguity:** How the dry-run count becomes visible at deploy time (one-shot log vs invocable-only helper).
  - **Resolution & Boundary:** **DEC-A3 (user decision, 2026-09-26, Option A).** `up()` writes the pre-mutation eligible count as a single `Log::info` line before mutating rows, so the count is recorded automatically in deploy logs; an idempotent re-run logs zero. The helper remains available for tests/tooling.
  - **Target Seam:** Feature: `up()` log assertion in `PdfEmbedBackfillMigrationTest` (one pre-mutation log line; zero on second run).

## 3. ⚠️ Assumed / Auto-Resolved / Out of Scope (The 20% Tail)

- **Scenario / Question:** Commit granularity across the two implementation phases (migration vs mapper/OpenAPI ordering).
  - **Handling:** `[Assumed / Auto-Resolved]` - One atomic commit per phase (Phase 1 after TASK-104, Phase 2 after TASK-205), mirroring the completed v1.0 plan's per-phase commit convention; phase order already encodes migration-before-mapper.
- **Scenario / Question:** Deferred reviewer findings (stale-position validation in `setPdfEmbedOverride`, null coercion on the optional boolean, `resolvePdfPresentation` input-type width, duplicate worker-source assertion).
  - **Handling:** `[Assumed / Out of Scope]` - Remain deferred per plan §3 (PDF-004 through PDF-007); revisit only if implementation exposes a concrete behavior gap.

## 4. 📝 Next Steps

- Score >= 80: proceed to the next SDLC phase. Hand off to the executor in a **new session** with:
  `/tdd-write-code Execute the plan in @plan/plan-refactor-pdf-viewer-toggle-v1.1.md`
- No new canonical domain terms were agreed; no `CONTEXT.md` update required.
- No ADR: DEC-A1/A2/A3 are reversible (count seam shape can change without data impact) and fully recorded here and in the plan.

---
> **User Decision Prompt:** The document has achieved a Readiness Score of 94/100. It is testable and viable. Do you want to **PROCEED** to the next phase, or do you want to **REFINE** and clarify further?
>
> **Answered: PROCEED (2026-09-26).** Remaining open items were auto-resolved per Section 3.
