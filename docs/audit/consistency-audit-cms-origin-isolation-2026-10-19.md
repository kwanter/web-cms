<!-- markdownlint-disable -->
> [!SUCCESS]
> **REMEDIATION STATUS: RESOLVED**
> Projected Readiness Score: **94/100** — Completeness 38/40, Clarity 28/30,
> Alignment 28/30; no Critical Flaw Veto. The plan now includes test-first
> expiration of legacy parent-domain cookies on public and CMS responses, an
> operator-approved driver-aware session revocation/cutover checklist, and
> separate sub-8-file tickets for executable driver settings and runbook updates.

# Consistency & Traceability Audit Report [Review Iteration 1]

**Readiness Score:** 79/100

**Status:** Below Threshold

**Upstream Artifacts:**

- [ ] PRD: No feature-specific PRD found. The PDF-viewer PRD is unrelated; the
  approved design is treated as the comprehensive user brief under the
  project's PRD fast-track allowance.
- [x] Spec: `docs/superpowers/specs/2026-10-19-cms-origin-isolation-design.md`
- [x] Plan: `plan-cms-origin-isolation-2026-10-19.md` (repo-root plan convention)
- [x] Glossary: `CONTEXT.md`
- [x] ADR: `docs/adr/0010-cms-origin-isolation.md`

---

## 1. Score Breakdown (Quality Gate 40/30/30)

- **Completeness (max 40):** 31/40 — Most design requirements map to plan
  tickets, but legacy parent-domain cookie expiry and the final approved session
  revocation procedure lack an explicit implementation/test gate.
- **Clarity (max 30):** 26/30 — Tickets generally name seams, files, RED/GREEN/
  VERIFY/COMMIT steps, and test commands. Ticket-016 spans eight files and
  exceeds the plan skill's maximum task size.
- **Alignment (max 30):** 25/30 — The plan and ADR align with the approved design
  on origins, cookies, CORS, previews, media, CSP, release inputs, and operator
  safety. The cookie cleanup omission is a direct spec-to-plan gap. No PRD
  story IDs exist; the approved design's user-visible behavior and acceptance
  criteria serve as the upstream brief under the project's fast-track allowance.
- **Weighted total before veto:** 82/100.
- **Critical Flaw Veto:** Yes — missing legacy-cookie cleanup/test coverage is a
  security-sensitive cutover gap. The final score is capped at 79/100.

---

## 2. Traceability & Blast-Radius Findings

### Critical Blockers (Must Fix to Reach >= 80)

1. **Missing legacy parent-domain cookie cleanup and verification**
   - **Source:** Design, “Legacy cookie transition,” which requires expiring
     `web-cms-session` and parent-domain `XSRF-TOKEN` cookies on public and CMS
     host responses before translation is enabled.
   - **Plan gap:** Ticket-003 tests the new admin cookie and public-host proxy
     gate, but does not require expiration of the legacy cookies on both hosts.
     Ticket-016 discusses driver-aware session-store revocation but explicitly
     avoids executing it; Ticket-017 has no operator cutover action for clearing
     cookies or revoking existing sessions after approval.
   - **Required correction:** Add a test-first ticket for emitting expiration
     cookies with the legacy name/domain on both public and CMS responses, and
     verify the new CMS cookie is the only active session cookie. Add a separate
     operator-approved cutover checklist to revoke sessions according to the
     effective `SESSION_DRIVER`, expire legacy cookies, and require a fresh CMS
     login before enabling GTranslate.

2. **Ticket-016 exceeds task-size limits**
   - **Item:** “Reconcile the effective session-driver contract.”
   - **Issue:** Its file impact is eight files. The TDD planning skill classifies
     8+ files as XL and requires decomposition. It also mixes executable env
     contract changes with operator-documentation changes.
   - **Required correction:** Split into separate size-S/M tickets: one for
     aligning the effective driver across templates, entrypoint, and preflight;
     another for documenting driver-aware revocation and cutover/rollback.
     Retain the operator confirmation gate before selecting the production
     source of truth.

### Minor Gaps (Assumed / Backlog)

- **PRD traceability:** No CMS-origin-specific PRD is present. The design has a
  complete goal, user-visible behavior, administrator behavior, acceptance
  criteria, alternatives, and verification plan. The project allows PRD
  fast-track for comprehensive requirements; map its acceptance criteria to the
  plan's `REQ-001`–`REQ-008` during remediation if a PRD remains out of scope.
- **No orphaned feature scope found:** SIPP runner, maintenance health route,
  release receipt, and updater smoke changes are justified by the approved
  design's origin split and deployment requirements.

---

## 3. Standards & Testability Audit

- **ADR Format Compliance:** PASS — ADR-0010 documents context, decision,
  alternatives, and consequences; all three ADR gates are met.
- **Domain Glossary Alignment:** PASS — no new court-domain terms or conflicts
  with `CONTEXT.md` were found.
- **Codebase Reality & Test Seams:** PARTIAL — the plan points to existing seams
  for proxy routing, CSP, API configuration, attachment delivery, preview
  signing, integration status, and updater smoke checks. Add dedicated tests for
  legacy-cookie expiration and the effective session-driver contract during
  remediation.
- **Quality constraints:** PASS — the plan references full suites, coverage
  thresholds, typecheck, lint, static analysis, client-boundary, ISR, and secret
  scan gates from `CONSTRAINTS.md`.

---

## 4. Action Plan (Corrective Actions)

- [ ] **PRD Updates:** None required if the approved design remains the
  comprehensive user brief; preserve the fast-track rationale in traceability.
- [ ] **Spec Updates:** None — legacy-cookie expiry and driver-aware revocation
  are already explicit in the approved design.
- [ ] **Plan Updates:** Add test-first coverage for legacy cookie expiration on
  both hosts and an operator-approved cutover checklist; split Ticket-016 into
  tasks of fewer than eight files.

---

## 5. Handoff

**Below threshold:** Return to `/tdd-plan-tasks` to resolve both blockers, then
rerun `/tdd-analyze`. Do not proceed to `/tdd-write-code` until the updated plan
passes the audit gate.
