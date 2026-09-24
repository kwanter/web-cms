<!-- markdownlint-disable -->
# Consistency and Traceability Audit Report [Review Iteration 3]

> **Historical snapshot (as-of 2026-09-23, pre-plan).** This iteration was
> written before the implementation plan existed and its artifact statuses and
> corrective actions are obsolete. Current state: PRD v1.2 / spec v1.2 approved,
> plan approved for isolated TDD and fully implemented (T01–T15) on
> `feature/pdf-viewer-overlay-navigation`; the findings below are a historical
> record, not current blockers. See iteration 5 for the latest audit.

**Readiness Score:** 90/100
**Status:** Good Enough for planning; NOT approved for implementation
**Audit Phase:** PRD-to-Spec, before a PDF viewer implementation plan exists

**Upstream Artifacts:**

- [x] PRD: `docs/prd/prd-pdf-viewer-overlay-navigation.md` (Draft v1.2)
- [x] Spec: `spec/spec-feature-pdf-viewer-overlay-navigation.md` (Draft v1.2)
- [ ] Plan: no PDF viewer plan yet; three-artifact traceability is not assessed
- [x] Glossary: `CONTEXT.md` (this isolated worktree's baseline)
- [x] ADR: `docs/adr/0009-private-pdf-delivery-cutover.md` (Proposed)
- [x] Prior audits: `docs/audit/consistency-audit-pdf-viewer-overlay-navigation-2026-09-23.md` (71/100) and `docs/audit/consistency-audit-pdf-viewer-overlay-navigation-2026-09-23-v2.md` (79/100)

---

## 1. Score Breakdown (Quality Gate 40/30/30)

- **Completeness: 38/40.** FEAT-001–007 and AC-001–022 map to requirements
  and public test seams; AC-015 and the expanded AC-011 are explicit. Plan
  tasks and live-host evidence do not yet exist.
- **Clarity: 27/30.** The pre-move deny, fragment-only link normalization,
  scoped preview, real-browser geometry, and fail-closed restoration have
  observable boundaries. The plan must pin browser tolerances and host
  evidence/fixture oracles.
- **Alignment: 25/30.** PRD v1.2, spec v1.2, and ADR-0009 agree on the temporary
  non-PDF availability exception, a possible fail-closed extension, and
  restoration before declaring the release complete. The PRD target-spec
  path is stale; `Attachment-Eligible File` is defined in the PRD/spec but is
  absent from this isolated branch's committed `CONTEXT.md`. Product/ADR
  approvals remain pending.
- **Critical Flaw Veto: No.** No fundamental contradiction or untestable
  requirement remains at the PRD-to-Spec stage.

---

## 2. Traceability and Blast Radius Findings

### Critical Blockers

- **None for planning.** Implementation and production cutover remain blocked
  by document approvals and host-level evidence; this score is not permission
  to deploy, move files, or begin coding.

### Resolved Findings from Iterations 1 and 2

- **Pre-move physical-file access:** The spec orders a write freeze, host
  storage-wide denial, fresh external GET/HEAD/Range proof while PDF files
  still exist, journaled private relocation, public-root rescan, and
  post-removal authorization checks
  (`spec/spec-feature-pdf-viewer-overlay-navigation.md:225-260`). This
  explicitly addresses `backend/public/.htaccess:21-24` (existing files
  bypass Laravel) and `backend/config/filesystems.php:41-51` (web-root disk).
- **Browser layout:** Real pdf.js, real browser geometry, four surfaces,
  varied page sizes, tall page, desktop/mobile, and a non-mocked worker are
  required (`spec/spec-feature-pdf-viewer-overlay-navigation.md:352-355,377-385`).
- **Ordinary PDF links:** Presentation fragments do not change exact path
  identity; external origins, prefix-lookalikes, traversal, and stored-link
  query strings do not grant access (`spec/spec-feature-pdf-viewer-overlay-navigation.md:132-146,283-287`).
- **Temporary non-PDF interruption:** PRD v1.2 expressly permits the
  write-frozen `/storage/` maintenance outage and a fail-closed extension,
  then requires prior direct/proxy access to return before release
  (`docs/prd/prd-pdf-viewer-overlay-navigation.md:33-44,139-148,334-342`).
  The spec maps AC-011 and requires host-level checks before/during/after
  denial (`spec/spec-feature-pdf-viewer-overlay-navigation.md:337-356,386-392`).

### Minor Gaps (Assumed / Backlog)

- **Broken target link:** `docs/prd/prd-pdf-viewer-overlay-navigation.md:7`
  names `/spec/spec-pdf-viewer-overlay-navigation.md`; the actual document is
  `spec/spec-feature-pdf-viewer-overlay-navigation.md`. The PRD author must
  correct it before implementation handoff.
- **Branch glossary parity:** This worktree was isolated from an unrelated
  dirty feature branch. Its `CONTEXT.md:60-67` defines `Editor Block` but not
  `Attachment-Eligible File`; the PRD and spec explicitly define the latter.
  Reconcile the shared glossary on integration, not by silently importing
  unrelated uncommitted editor-plan changes.
- **Host evidence and browser oracle:** The plan must specify fixture bytes,
  direct/proxy status and headers, the failed-cutover guard check, the
  baseline-vs-restored non-PDF comparison, CSS-pixel rounding, viewports, and
  authentication setup. These are plan-ready details, not missing product
  outcomes.
- **Approval:** PRD and spec remain Draft; ADR-0009 remains Proposed.
  `docs/prd/prd-pdf-viewer-overlay-navigation.md:421-423` explicitly bars
  implementing from the draft alone. The user requested a plan now, not
  implementation approval.

---

## 3. Standards and Testability Audit

- **ADR format: PASS, decision approval pending.** The off-web-root move is
  difficult to reverse, surprising without the physical-file bypass, and
  compares genuine permanent-authorization alternatives.
- **Domain glossary: PARTIAL.** `Editor Block` matches `CONTEXT.md`; the
  locally defined `Attachment-Eligible File` needs integration into the
  shared glossary before implementation.
- **Codebase reality and test seams: PASS for planning.** Backend HTTP tests
  require real storage and DB state, preview tests use real signature
  validation, and browser/host tests reject mocked layout or web serving.
  No application tests or production migration were run for this audit.

---

## 4. Action Plan (Corrective Actions)

- [ ] **PRD author:** Correct the target-spec path and record explicit product
  approval before implementation; do not weaken the non-PDF restoration rule.
- [ ] **Spec/ADR owner:** Record approval only after the host-rehearsal plan
  and rollback constraints are reviewed. Resolve glossary parity via the
  appropriate shared-context integration.
- [ ] **Plan author:** Draft test-first vertical slices for private writes,
  published/direct/proxy access, scoped preview, admin reading, four viewer
  surfaces, and fail-closed old-file cutover. Require a three-artifact audit
  and host proof before any code/cutover execution.

**Quality gate outcome:** 90/100. The user's instruction to audit and then
prepare the plan is treated as PROCEED **to planning only**. This report does
not change either previous audit or authorize application code or migration.
