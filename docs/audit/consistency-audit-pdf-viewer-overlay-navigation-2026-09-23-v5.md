# PRD–Spec–Plan Consistency Audit [Review Iteration 5]

> **Historical snapshot (as-of 2026-09-23).** The amended plan was approved for
> isolated TDD execution and the implementation has since completed on
> `feature/pdf-viewer-overlay-navigation`; the gate statuses and line
> references below are **not** the current release gate. Current state:
> `plan/plan-feature-pdf-viewer-overlay-navigation-v1.0.md` (all tickets
> recorded) + `ops/PDF_CUTOVER_REHEARSAL.md` (operator-owned host rehearsal).
> Plan line ranges cited below are approximate — the plan has grown since.

**Readiness Score:** 92/100
**Status:** Good Enough for revised-plan approval; NOT permission to implement
**Review scope:** PRD v1.2 (Approved), spec v1.2 (Approved), amended PDF viewer
plan v1.0 (Draft), accepted ADR-0009, and clarification report v3.

This audit supersedes v4's evaluation of the *earlier* Draft plan without
overwriting historical reports. The user chose a no-early-deploy strategy
(option A); changes to the plan express that choice, not a change to the
product access rules.

## 1. Readiness Score (40/30/30)

| Criterion | Score | Assessment |
| --- | ---: | --- |
| Completeness | 37/40 | All FEAT-001–007 outcomes map to REQ-001–014 and remain covered by T01–T15; the FEAT IDs are traced by outcome group in §2 below (the spec's own matrices use REQ IDs, so FEAT-001–006 do not appear there as rows). Production activation now has a negative preflight. |
| Clarity and testability | 27/30 | Code/test versus production activation, collision outcomes, extra legacy roots, physical denial, and read-only inventory have observable seams. Exact rehearsal rule and command filenames are execution details, not assumed evidence. |
| Alignment | 28/30 | Production inventory precedes private-delivery enablement (REQ-012); deny precedes deployment/move while physical files exist, and post-cutover non-PDF restoration is required (REQ-013–014, ADR-0009, PRD AC-011). Separate operator approvals still apply. |
| **Total** | **92/100** | **Critical Flaw Veto: None.** |

## 2. Three-Artifact Traceability

| PRD outcome | Spec contract | Revised plan seam | Result |
| --- | --- | --- | --- |
| FEAT-001–005, AC-001–010/012/014–017: four surfaces, stable navigation, assistive access, source failures | REQ-008–011 and spec §§5–6 | T06–T10, T15 and authenticated/signed sources | Aligned; real browser and worker remain required, not yet executed. |
| FEAT-006, AC-011/018: non-PDF/external behavior and the temporary maintenance exception | REQ-007–008/013–014; spec §5 AC-011 | T00, T03, T10, T14–T15; release preflight and rollback §6 | Aligned; non-PDF access must return before release completion. |
| FEAT-007, AC-013/019–022: private new/old PDFs, reference revocation, preview scope | REQ-001–007/012–014, SEC-001 | T01–T06 and T11–T14; inventory and guarded activation §6.1 | Aligned; no proxy-origin signing bypass or public legacy-byte exception. |

The earlier exact-ID check in audit v4 verified AC-001–022 in the PRD and
both matrices and FEAT-001–007 in the PRD. This revision preserves those
matrix rows (`plan/plan-feature-pdf-viewer-overlay-navigation-v1.0.md:527-536`).
The PRD→spec and spec→plan target links remain correct; the shared
`Attachment-Eligible File` glossary term remains unchanged. No PRD/spec/ADR
scope or status changed in this remediation.

## 3. Security and Cutover Re-Audit

- **V3 veto resolved:** Code and tests can proceed only on the feature branch
  or controlled fixture hosts. The plan forbids early merge/package/deploy of
  any PDF feature (`plan/plan-feature-pdf-viewer-overlay-navigation-v1.0.md:18-28`).
  Phase 1 and 4 gates cannot be mistaken for production authorization.
- **Inventory before enablement:** T13 owns all production roots, aliases,
  unexpected MIME/extensions, collisions, and extra direct/proxy allowlist
  roots, with hostile-path and T03 regression tests. An operator-approved
  read-only `--dry-run` isolated tool artifact must reconcile the *actual*
  production roots and database before any feature deployment; tests on fake
  disks are explicitly insufficient (`plan/plan-feature-pdf-viewer-overlay-navigation-v1.0.md:436-463`).
- **Executable production order:** After both-layout rehearsal evidence,
  production inventory, and separate authorization, freeze writes; prove
  storage-wide denial through external GET/HEAD/Range while PDFs are still
  physical; deploy the authorized release **behind the active guard** so its
  migration command exists; move and rescan until no public PDF bytes remain;
  only then remove the guard and verify PDF and non-PDF direct/proxy behavior
  (`plan/plan-feature-pdf-viewer-overlay-navigation-v1.0.md:540-570`). This
  matches spec REQ-012–014 (`spec/spec-feature-pdf-viewer-overlay-navigation.md:219-262`)
  and ADR-0009 (`docs/adr/0009-private-pdf-delivery-cutover.md:16-38`).
- **Failed preflight is testable:** Missing/stale inventory, an unproved deny
  or missing-file route on either layout, missing operator permission, residual
  or unknown public paths, untested proxy roots, and post-guard access
  regression all have refusal/retained-guard outcomes
  (`plan/plan-feature-pdf-viewer-overlay-navigation-v1.0.md:560-570`). T00
  treats `.htaccess` as baseline only; T14 owns separately approved host-rule
  proposals and real-host rehearsal (`plan/plan-feature-pdf-viewer-overlay-navigation-v1.0.md:466-500`).
- **Non-PDF restoration:** The whole `/storage/` denial can cause temporary
  non-PDF downtime. A failure after denial retains the guard, potentially
  extending that outage; release completion still requires old non-PDF access
  restored (`docs/prd/prd-pdf-viewer-overlay-navigation.md:334-342`,
  `plan/plan-feature-pdf-viewer-overlay-navigation-v1.0.md:581-584`).

## 4. Findings and Remaining Gates

**Critical contradictions:** None in the revised documents. The 79/100
pre-remediation clarification report remains historically accurate; its
remediation status points to this 92/100 re-audit. The precise file names for
the T13 runner and T14 host fixture must be selected during implementation,
not inferred from an audit. The controlled-host deny and routing evidence,
production inventory, and browser geometry do not yet exist.

**Before implementation (historical):** At the time of this audit the amended
plan was still `Draft` and required explicit approval. It was subsequently
approved for isolated TDD execution (see the plan header) — this paragraph is
a historical record, not an outstanding gate. Execute only test-first tickets
under the no-early-deploy boundary. Host rehearsal, production read-only
inventory, cutover, and production deployment each need separately scoped
operator authorization; approving this plan does not grant any of those
permissions.

**Verification performed:** Read-only comparison of PRD, spec, ADR, amended
plan, and prior clarification; two independent targeted reviewer passes.
No application tests, real-browser checks, host probes, or migration were run.

**User decision:** The revised plan reaches **92/100**. **PROCEED** to explicit
approval of this amended Draft plan for isolated TDD work, or **REFINE** it
further? Neither decision authorizes production operations.

**Post-audit decision (2026-09-23):** The user chose **PROCEED** and explicitly
approved the revised plan for isolated TDD execution. The audit score and
historical Draft-state assessment above remain unchanged. Host rehearsal,
production inventory access, deployment, and cutover still require their own
operator authorization.
