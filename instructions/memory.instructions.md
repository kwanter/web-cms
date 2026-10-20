# Project Memory Log

> Active Location: `instructions/memory.instructions.md`
> This file is managed by the `memory-manager` skill.
> It persists context across chat sessions to prevent knowledge loss.

---

## Knowledge Base

### Architecture & Patterns

### Dead-Ends (Do NOT Repeat)

| # | Attempted | Why It Failed | Correct Solution |
| --- | --- | --- | --- |

### Key Metrics & Baselines

---

## Session Checkpoints

## Session Checkpoint: 2026-10-19

- **Active Memory Path:** `instructions/memory.instructions.md`
- **Current SDLC Phase:** Planning
- **Active Artifacts:**
  - `docs/superpowers/specs/2026-10-19-cms-origin-isolation-design.md` — Status: approved by user.
  - `docs/adr/0010-cms-origin-isolation.md` — Status: accepted.
  - `plan-cms-origin-isolation-2026-10-19.md` — Status: drafted and committed; awaiting user review.
- **Achieved Milestones:**
  - Committed origin-isolation design and ADR on `feature/cms-origin-isolation` (`1b925b23`).
  - Created and committed a 17-ticket TDD implementation plan (`f52ba9b3`).
  - Verified design risks around Sanctum/CORS, host routing, public preview/media origins, session-driver mismatch, SIPP runner, and Updater smoke inputs.
- **Dead-Ends (Do NOT Repeat):**
  - **Attempted:** Run markdownlint on the design/plan files.
  - **Reason:** No markdownlint executable is installed in the project environment.
  - **Note:** `git diff --check` was used for whitespace verification instead.
- **Updated Files:**
  - `docs/superpowers/specs/2026-10-19-cms-origin-isolation-design.md` — approved CMS/public origin separation design.
  - `docs/adr/0010-cms-origin-isolation.md` — accepted trust-boundary decision.
  - `docs/INDEX.md` — linked the design and ADR.
  - `plan-cms-origin-isolation-2026-10-19.md` — implementation slices and verification gates.
- **Decisions Made:**
  - Public site/API/media stay on `pn-tanahgrogot.go.id` / `api.pn-tanahgrogot.go.id`; CMS frontend/auth API move to `admin.pn-tanahgrogot.go.id` / `api.admin.pn-tanahgrogot.go.id`.
  - CMS sessions use a new cookie scoped to `.admin.pn-tanahgrogot.go.id`; credentialed CORS and stateful browser Origin checks are restricted to the CMS frontend.
  - Keep public `FRONTEND_URL`, signed previews, and public media separate from CMS API configuration. No production DNS, environment, session-store, or deployment changes without separate operator approval.
  - Implementation is blocked until the uncommitted public-translation work in `feature/local-image-previews` is finalized and integrated.
- **Next Action / Pending:**
  - User reviews and approves `plan-cms-origin-isolation-2026-10-19.md`.
  - Then run `/tdd-analyze` in a new session before `/tdd-write-code`.
  - Confirm the effective production `SESSION_DRIVER` and supported nested cPanel host/TLS routing before cutover.

<!-- checkpoint-tail: Approved CMS-origin design and TDD plan are committed on feature/cms-origin-isolation; wait for plan review and translation-branch integration before implementation. -->

---

## Session Checkpoint: 2026-10-19

- **Active Memory Path:** `instructions/memory.instructions.md`
- **Current SDLC Phase:** Artifact Consistency Audit
- **Active Artifacts:**
  - `docs/superpowers/specs/2026-10-19-cms-origin-isolation-design.md` — Status: approved by user.
  - `docs/adr/0010-cms-origin-isolation.md` — Status: accepted.
  - `plan-cms-origin-isolation-2026-10-19.md` — Status: Below audit threshold; remediation needed.
  - `docs/audit/consistency-audit-cms-origin-isolation-2026-10-19.md` — Status: Iteration 1, readiness 79/100.
- **Achieved Milestones:**
  - Completed traceability audit of the design, ADR, plan, glossary, and quality constraints.
  - Saved the audit report and checkpoint at the user's request.
- **Dead-Ends (Do NOT Repeat):**
  - **Attempted:** Complete the artifact audit without a feature-specific PRD.
  - **Reason:** No CMS-origin PRD exists; the unrelated PDF-viewer PRD does not apply.
  - **Note:** The user-approved design is comprehensive enough for the project's PRD fast-track, but retain the bypass rationale in traceability.
- **Updated Files:**
  - `docs/audit/consistency-audit-cms-origin-isolation-2026-10-19.md` — audit findings and readiness score.
  - `instructions/memory.instructions.md` — appended audit checkpoint.
- **Decisions Made:**
  - Do not proceed to implementation until the plan covers legacy parent-domain `web-cms-session` and `XSRF-TOKEN` expiration on both hosts, and includes an operator-approved session revocation step conditional on effective `SESSION_DRIVER`.
  - Split Ticket-016 because its eight-file impact exceeds the TDD task-size limit.
- **Next Action / Pending:**
  - Return to `/tdd-plan-tasks` in this session to remediate those plan blockers; do not edit the plan while acting as auditor.
  - Rerun `/tdd-analyze` after plan remediation; proceed to `/tdd-write-code` only after the readiness gate passes.

<!-- checkpoint-tail: Iteration 1 audit scored 79/100; fix legacy cookie cutover coverage and split the oversized session-driver ticket before implementation. -->

---

## Session Checkpoint: 2026-10-19 — Plan Remediation

- **Active Memory Path:** `instructions/memory.instructions.md`
- **Current SDLC Phase:** Plan Remediation
- **Active Artifacts:**
  - `plan-cms-origin-isolation-2026-10-19.md` — Status: revised; projected readiness 94/100.
  - `docs/audit/consistency-audit-cms-origin-isolation-2026-10-19.md` — Status: iteration 1 findings retained; remediation marked resolved.
- **Achieved Milestones:**
  - Added test-first legacy-cookie expiration coverage on public and CMS hosts.
  - Added an operator-approved, driver-aware session revocation/cutover checklist.
  - Split the eight-file session-driver ticket into separate configuration and runbook tickets.
- **Dead-Ends (Do NOT Repeat):**
  - None in this remediation.
- **Updated Files:**
  - `plan-cms-origin-isolation-2026-10-19.md` — remediation for audit blockers.
  - `docs/audit/consistency-audit-cms-origin-isolation-2026-10-19.md` — resolved status and projected score.
- **Decisions Made:**
  - Do not clear production session stores or deploy; these remain separate operator-approved actions.
- **Next Action / Pending:**
  - Re-run `/tdd-analyze` against the revised plan to confirm the projected score and traceability.
  - Proceed to `/tdd-write-code` only after the audit gate passes and public-translation work is integrated.

<!-- checkpoint-tail: Plan remediation adds legacy-cookie expiry coverage and a driver-aware operator cutover checklist; projected readiness 94/100 pending re-audit. -->

---
