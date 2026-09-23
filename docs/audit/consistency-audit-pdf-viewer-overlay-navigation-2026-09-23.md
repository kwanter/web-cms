<!-- markdownlint-disable -->
# Consistency and Traceability Audit Report [Review Iteration 1]

**Readiness Score:** 71/100\
**Status:** Below Threshold (< 80); critical flaw veto applies\
**Audit Phase:** PRD-to-Spec, before a PDF implementation plan exists

**Upstream Artifacts:**

- [x] PRD: `docs/prd/prd-pdf-viewer-overlay-navigation.md` (Draft v1.1)
- [x] Spec: `spec/spec-feature-pdf-viewer-overlay-navigation.md` (Draft v1.0)
- [ ] Plan: no PDF viewer implementation plan exists; three-way traceability
  cannot yet be assessed
- [x] Glossary: `CONTEXT.md`
- [x] Decision: `docs/adr/0009-private-pdf-delivery-cutover.md` (Proposed)

---

## 1. Score Breakdown (Quality Gate 40/30/30)

- **Completeness: 32/40** — FEAT-001–007 and AC-001–022 are substantially
  covered, but the cutover denial mechanism and browser-layout verification
  are missing public test seams.
- **Clarity: 21/30** — The pre-move denial sequence cannot be executed as
  written while static PDF files remain web-served. Ordinary PDF links with
  fragments have conflicting authorization semantics.
- **Alignment: 18/30** — The security intent aligns with the PRD, but the
  cutover contract conflicts with the web-server routing reality. The PRD
  target-spec path differs from the actual spec path, and product approval
  has not been recorded in the still-Draft PRD.
- **Critical Flaw Veto: Yes** — A still-public physical PDF can bypass a
  Laravel-only maintenance denial. Cap remains 79 even if weighted scores
  improve before this issue is resolved.

---

## 2. Traceability and Blast Radius Findings

### Critical Blockers (Must Fix to Reach >= 80)

- **Missing coverage — FEAT-007, AC-013/020/021, cutover access denial:**
  `spec/spec-feature-pdf-viewer-overlay-navigation.md:206–215` requires
  denying PDF byte requests before moving public files but specifies no
  enforceable direct-URL denial while those files still exist. The cPanel
  public disk is a real web-served directory
  (`backend/config/filesystems.php:41–51`,
  `ops/CPANEL_DEPLOYMENT.md:69–75`), and `backend/public/.htaccess:21–24`
  sends a request to Laravel only if the physical file is absent. The spec's
  rejection of relying on interception of still-public files
  (`spec/...:59–62`) leaves the pre-move maintenance phase without a proven
  enforcement boundary. **Remediation:** define and host-test the exact
  freeze/deny/move/reopen sequence; require direct-URL denial for each
  still-public file during cutover or explicitly obtain a revised product
  decision on the exposure window. Do not assume an app route or maintenance
  page denies static bytes. Rehearse both supported cPanel layouts.
- **Missing coverage — FEAT-003, AC-001/010, zero viewer movement:**
  The PRD requires zero outer-page scroll or viewer-position changes on
  every surface (`docs/prd/prd-pdf-viewer-overlay-navigation.md:189–195`).
  `spec/...:309–310` names fake pdf.js component tests, which cannot verify
  real layout, a tall PDF page, mobile viewport behavior, or a change in
  rendered page dimensions. **Remediation:** add a real-browser visual/
  geometry acceptance seam that measures document scroll and viewer bounding
  rectangle across published, signed preview, editor, and Media Library
  surfaces, including differently sized and tall pages.
- **Cross-document contradiction — AC-019 ordinary links:**
  The PRD counts an ordinary link to a CMS-managed PDF as a published
  reference (`docs/prd/prd-pdf-viewer-overlay-navigation.md:360–364`). The
  spec rejects fragments as evidence (`spec/...:119–129`), so an ordinary
  link such as `/storage/attachments/report.pdf#page=2` does not count
  although its target path identifies the same PDF. **Remediation:** define
  canonical link identity explicitly: distinguish harmless in-document
  presentation fragments from path/origin/query changes that must never
  confer authorization; test both allowed and rejected cases.

### Minor Gaps (Assumed / Backlog)

- **AC-015 traceability:** REQ-009 and the two-viewer test seam cover
  independent state, but `spec/...:288–297` omits AC-015 from its acceptance
  mapping. `[Assumed / Backlog]` Add the explicit mapping while revising the
  spec.
- **No PDF plan:** Full PRD-to-Spec-to-Plan coverage and task-level mocking
  audit remain unavailable. `[Assumed / Backlog]` Repeat this audit after a
  plan is drafted; do not infer plan readiness from this report.
- **Artifact path and status:** The PRD names
  `/spec/spec-pdf-viewer-overlay-navigation.md` as its target (`docs/prd/...:7`)
  while the actual artifact is `spec/spec-feature-pdf-viewer-overlay-navigation.md`.
  The PRD is Draft and ADR-0009 Proposed. `[Assumed / Backlog]` Align the
  link and record product/decision approval before implementation.

---

## 3. Standards and Testability Audit

- **ADR format compliance: PASS.** ADR-0009 is hard to reverse, surprising
  without the cPanel public-disk constraint, and records genuine alternatives;
  its Proposed status is appropriate until the design clears review.
- **Domain glossary alignment: PASS.** `Editor Block` and
  `Attachment-Eligible File` match `CONTEXT.md` and retain `_Avoid_` syntax.
- **Codebase reality and test seams: FAIL until remedied.** The backend HTTP
  and signed-preview seams correctly demand real DB and signature checks;
  host-level validation is named for direct bytes. The pre-move static-file
  bypass has no enforceable cutover seam, and browser-layout behavior lacks
  a real-viewport seam. No application tests were run in this document audit.

---

## 4. Action Plan (Corrective Actions)

- [ ] **PRD author:** Align the Target Technical Spec link with the actual
  spec path; record formal product approval when ready. If denial throughout
  the maintenance interval cannot be achieved on the host, obtain a new
  product decision rather than silently weakening the privacy promise.
- [ ] **`/tdd-spec` author:** Resolve all three blockers in Section 2, add
  AC-015 to the traceability table, and update ADR-0009 if the approved
  cutover architecture changes. Do not modify application code in this phase.
- [ ] **`/tdd-plan-tasks` author:** Only after the spec clears the quality
  gate, create a plan with explicit red/green/verify slices for storage
  migration, authorized delivery, and real-browser navigation checks.
- [ ] **Audit rerun:** Re-evaluate PRD-to-Spec readiness after remediation;
  once a plan exists, perform the complete three-artifact audit.

**Quality gate outcome:** 71/100, below the 80-point threshold. Return to
`/tdd-spec` for remediation; this is not implementation approval.
