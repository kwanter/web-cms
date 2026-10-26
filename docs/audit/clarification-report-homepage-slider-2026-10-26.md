# TDD Clarification Report [Review Iteration 1]

> [!SUCCESS]
> REMEDIATION STATUS: RESOLVED
> Document-level remediation was incorporated into plan version 1.3 on
> 2026-10-26. C-01 now stops implementation before Slice 1 on below-floor
> coverage. C-02 requires confirmed-static PNG/WebP selection, rejects animated
> or indeterminate status, and adds an inspection-capability gate. Packet 2A
> documentation is split into dependent 2A-doc; 3A includes its fifth artifact
> file. Projected author readiness: 38/40 + 29/30 + 28/30 = 95/100.
> This is not independent re-audit approval or passing implementation evidence.
> Coverage measurements and inspection capability remain unverified. The
> original clarification assessment and decision history are preserved below.

**Target Document:** `plan/homepage-slider.md`, version 1.2
**Reference Specification:** `spec/spec-feature-homepage-slider.md`
**Readiness Score:** 90/100
**Status:** Good Enough, pending incorporation of resolved decisions

## Score Breakdown

- **Completeness (max 40):** 37/40. All acceptance IDs map to packets; the baseline stop condition is now clarified.
- **Clarity and Testability (max 30):** 27/30. Image animation eligibility has an explicit rejection boundary.
- **Alignment and Constraints (max 30):** 26/30. Coverage floors remain mandatory; the existing ADR/codegen conflict remains gated.
- **Critical Flaw Veto:** None for clarified requirements. Implementation feasibility and delivery gates remain unverified.

This score assesses document clarity, not passing implementation. The user chose
PROCEED to finalize clarification, not to waive delivery gates or authorize code.
No tests or terminal commands were executed during clarification.

## 1. Critical Findings

No unanswered blocking requirement questions remain. C-01 and C-02 must be
incorporated into the plan before execution. Inspection capability remains
unverified and must not be represented as available without evidence.

## 2. Resolved Items and Pre-Agreed Boundaries

### C-01: Baseline coverage failure stops implementation

- **Original Ambiguity:** The plan blocks completion below the coverage floor but does not explicitly stop Slice 1.
- **Resolution and Boundary:** The user selected option A. If either backend or frontend baseline line coverage is below 75%, stop before Slice 1. Resume only after separately approved remediation meets the required gate.
- **Target Seam:** Step 0 full-suite coverage reports, recorded percentages, and command results.
- **Required Plan Update:** Add the explicit stop/resume condition to Step 0 and align downstream phase gates. Do not expand slider scope into repository-wide coverage remediation.

### C-02: Unknown animation status is not eligible

- **Original Ambiguity:** "Reject known animated inputs" could admit PNG/WebP files whose animation status is unknown.
- **Resolution and Boundary:** The user selected option A. PNG/WebP selection requires inspection confirming a static image. Reject animated or indeterminate status. JPEG remains subject to ordinary image validation.
- **Target Seam:** Admin HTTP validation using confirmed-static, animated, and indeterminate PNG/WebP fixtures.
- **Required Plan Update:** Align the feature contract, packets 1B/1F, and risks with this fail-closed rule. Verify inspection capability before claiming implementation feasibility.

## 3. Assumed / Auto-Resolved / Out of Scope

The following minor details were finalized after the user's explicit PROCEED.
They are recommendations for plan revision, not implemented behavior.

- **Validation failure:** `[Assumed / Auto-Resolved]` Use existing 422 field-error envelopes for ineligible media, without partial persistence.
- **Inspection capability:** `[Assumed / Auto-Resolved]` Verify existing capabilities before implementing C-02. Missing capability requires escalation, not permissive acceptance or an unauthorized dependency.
- **Packet sizing:** `[Assumed / Auto-Resolved]` Recalculate 2A/3A file impact to include OpenAPI artifacts and document assertions. Split oversized packets without changing vertical milestones.
- **Policy conflict:** `[Assumed / Auto-Resolved]` Preserve ADR-002 escalation rules. PROCEED does not authorize frontend code generation, gate removal, or coverage waivers.

## 4. Next Steps

1. Use `/tdd-plan-tasks` to incorporate C-01, C-02, and packet-impact corrections into the existing plan without discarding unchecked tasks.
2. Verify the revised artifact before `/tdd-write-code`.
3. No glossary changes or new ADR are required by these clarifications alone.
4. Treat baseline measurements, inspection feasibility, and implementation verification as pending work.

## User Decision

The user selected PROCEED at 90/100 to finalize this clarification report.
The user subsequently authorized saving this report and the project checkpoint.
The specification, implementation plan, and application source remain unchanged
by this clarification session.
