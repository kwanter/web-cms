<!-- markdownlint-disable -->
# Consistency and Traceability Audit Report [Review Iteration 2]

> **Historical snapshot — superseded (as-of 2026-09-23, pre-plan).** This
> iteration was written before the implementation plan existed; its 79/100
> veto, missing-plan finding, and status claims are **not** the current
> release gate. Current state: PRD v1.2 / spec v1.2 approved, plan approved for
> isolated TDD and fully implemented (T01–T15). Latest audit: iteration 5
> (`consistency-audit-pdf-viewer-overlay-navigation-2026-09-23-v5.md`).

**Readiness Score:** 79/100 (raw rubric: 87/100; critical flaw veto)\
**Status:** Below Threshold (< 80)\
**Audit Phase:** PRD-to-Spec; no PDF viewer implementation plan exists

**Upstream Artifacts:**

- [x] PRD: `docs/prd/prd-pdf-viewer-overlay-navigation.md` (Draft v1.1)
- [x] Spec: `spec/spec-feature-pdf-viewer-overlay-navigation.md` (Draft v1.1)
- [ ] Plan: no PDF viewer plan exists; three-way traceability is not assessed
- [x] Glossary: `CONTEXT.md`
- [x] Decision: `docs/adr/0009-private-pdf-delivery-cutover.md` (Proposed)
- [x] Previous audit: `docs/audit/consistency-audit-pdf-viewer-overlay-navigation-2026-09-23.md` (Iteration 1, 71/100)

---

## 1. Score Breakdown (Quality Gate 40/30/30)

- **Completeness: 38/40.** FEAT-001–007 and AC-001–022 have traceable
  requirements and public test seams. AC-015 is explicitly mapped. The PDF
  implementation plan and deployment evidence do not exist yet.
- **Clarity: 27/30.** The cutover sequence is ordered and observable, ordinary
  link fragments have explicit path-matching semantics, and geometry has a
  real-browser seam. The browser-coordinate tolerance and deployment evidence
  format need pinning before execution.
- **Alignment: 22/30.** The temporary storage-wide guard was explicitly chosen
  by the user and is consistent across the revised spec and ADR. The upstream
  PRD still excludes non-PDF byte-access changes without acknowledging the
  temporary outage. Its target-spec link is stale and its approval remains
  Draft; ADR-0009 remains Proposed.
- **Critical Flaw Veto: Yes.** The spec's approved temporary non-PDF outage
  has not been recorded as an exception in the executable upstream PRD.
  The raw 87/100 is therefore capped at 79/100. This is an artifact-alignment
  failure, **not** a request to revisit the user's choice of a storage-wide
  maintenance guard.

---

## 2. Traceability and Blast Radius Findings

### Critical Blocker (Must Fix to Reach >= 80)

- **Cross-document contradiction / orphaned operational exception — FEAT-006,
  AC-011, temporary non-PDF availability:** The PRD calls non-PDF byte access
  a non-goal and requires existing non-PDF behavior to remain intact
  (`docs/prd/prd-pdf-viewer-overlay-navigation.md:33-39,90-92,133-139,317-324,218-222`).
  The spec expressly permits denial of the entire public `/storage/` tree
  during cutover, temporarily making non-PDF assets unavailable
  (`spec/spec-feature-pdf-viewer-overlay-navigation.md:52-57,222-241`);
  ADR-0009 repeats that consequence
  (`docs/adr/0009-private-pdf-delivery-cutover.md:20-27`). The user chose this
  temporary outage during audit remediation, but the PRD has not incorporated
  that decision. **Remediation:** the PRD author records the narrow,
  write-frozen maintenance-window exception and its observable restoration
  before release, while retaining the after-cutover non-PDF access guarantee.
  No new A/B architecture decision is needed.

### Previous Critical Blockers: Resolved in the Revised Contract

- **Pre-move physical-file denial:** `spec/spec-feature-pdf-viewer-overlay-navigation.md:222-256,350,380-384`
  orders freeze, host-enforced storage-wide denial, fresh external GET/HEAD/Range
  proof while files still physically exist, journaled relocation, public-root
  rescan, guard removal, and post-removal verification. A failed initial guard
  aborts before migration; later failure keeps the guard active. ADR-0009
  agrees (`docs/adr/0009-private-pdf-delivery-cutover.md:20-36`). This
  addresses the existing-file bypass in `backend/public/.htaccess:21-24` and
  the real public-disk layout in `backend/config/filesystems.php:41-51`.
- **Real-browser geometry:** `spec/spec-feature-pdf-viewer-overlay-navigation.md:348,371-379`
  requires real pdf.js and worker, four surfaces, differently sized/tall PDF
  pages, desktop/mobile viewports, document scroll and viewer rectangle
  measurements; mocked DOM geometry is explicitly insufficient.
- **Ordinary PDF link fragments:** `spec/spec-feature-pdf-viewer-overlay-navigation.md:129-143,278-282`
  discards only a presentation fragment before exact path matching, while
  rejecting external origins, query-bearing stored links, and lookalike paths.
  This restores AC-019 for ordinary links with harmless fragments.
- **AC-015:** now mapped at `spec/spec-feature-pdf-viewer-overlay-navigation.md:193-195,328,347`.

### Minor Gaps (Assumed / Backlog)

- **Stale target link and approval:** The PRD points to a nonexistent target
  spec at `docs/prd/prd-pdf-viewer-overlay-navigation.md:7`; align it with
  `spec/spec-feature-pdf-viewer-overlay-navigation.md`. PRD Draft status
  (`docs/prd/prd-pdf-viewer-overlay-navigation.md:403-405`) and ADR Proposed
  status (`docs/adr/0009-private-pdf-delivery-cutover.md:4`) bar implementation
  approval even after an artifact-consistency score passes.
- **Browser oracle and fixture matrix:** Pin a deterministic CSS-pixel
  rounding/tolerance rule and desktop/mobile fixture sizes, tall-page behavior,
  and authenticated surface setup in the plan. Avoid substituting component
  mocks for actual geometry (`spec/spec-feature-pdf-viewer-overlay-navigation.md:348,371-379`).
- **Host rehearsal evidence:** The plan must specify per-layout external
  GET/HEAD/Range and CDN/cache evidence with physical, misleading-extension,
  alias, and non-PDF fixtures; compare restored non-PDF access to a baseline.
  A CI test alone cannot authorize cutover
  (`spec/spec-feature-pdf-viewer-overlay-navigation.md:214-256,350,380-384`).
- **No PDF plan:** Task-level PRD-to-Spec-to-Plan traceability, migration
  rollback steps, and test fixtures need a separate audit once a plan exists.
  Do not infer implementation readiness from this PRD-to-Spec audit.

---

## 3. Standards and Testability Audit

- **ADR format compliance: PASS (approval pending).** ADR-0009 records a
  hard-to-reverse storage move, a non-obvious physical-file bypass, and real
  alternatives. It remains Proposed until upstream scope is aligned.
- **Domain glossary alignment: PASS.** `Editor Block` and
  `Attachment-Eligible File` follow `CONTEXT.md:62-74` with rejected synonyms
  under `_Avoid_`.
- **Codebase reality and test seams: PASS for specification, not execution.**
  Backend feature seams use real DB, file bytes, and signatures; browser
  geometry demands an actual browser; host denial requires actual host
  requests. No tests, migrations, or host changes were run in this audit.

---

## 4. Action Plan (Corrective Actions)

- [ ] **PRD author (`/tdd-prd`):** Record the user's approved, temporary
  storage-wide maintenance outage as an exception to the non-PDF access
  non-goal/FEAT-006/AC-011, with after-cutover restoration; correct the target
  spec link and seek explicit product approval. Do not broaden steady-state
  non-PDF access changes.
- [ ] **Spec author (`/tdd-spec`):** Recheck PRD-to-Spec wording after the PRD
  update; keep the existing host-tested deny sequence and ADR-0009 aligned.
  Do not perform migration or application implementation during remediation.
- [ ] **Plan author (`/tdd-plan-tasks`):** After the PRD/Spec quality gate,
  create test-first vertical slices and specify the browser oracle and
  per-layout host rehearsal evidence. Request a three-artifact audit before
  implementation.
- [ ] **Audit rerun:** Reassess the revised PRD against spec v1.1 and ADR-0009;
  do not mark Iteration 1 resolved by changing its historical report.

**Quality gate outcome:** 79/100, below the 80-point threshold. Return to the
PRD author to encode the already-approved maintenance exception. This is not
implementation or production migration approval.
