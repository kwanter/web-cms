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

## Session Checkpoint: 2026-10-20 — Ticket-004 Implementation

- **Active Memory Path:** `instructions/memory.instructions.md`
- **Current SDLC Phase:** Implementation (Ticket-004 complete; the 18-ticket plan remains in progress).
- **Active Artifacts:**
  - `docs/superpowers/specs/2026-10-19-cms-origin-isolation-design.md` — Status: approved by user; document review pending.
  - `docs/adr/0010-cms-origin-isolation.md` — Status: accepted.
  - `plan-cms-origin-isolation-2026-10-19.md` — Status: Ticket-004 complete; remaining tickets pending.
- **Achieved Milestones:**
  - Committed Ticket-004 as `b92110c7` on `feature/cms-origin-isolation`; no push or deployment. The code worktree was clean after commit; this checkpoint is the only current uncommitted change.
  - Added exact CMS-Origin validation for stateful auth/admin API and Sanctum CSRF-cookie requests; host guards cover public/CMS API groups, Filament, Livewire, and updater routes.
  - Removed `X-Forwarded-Host` from Laravel's trusted proxy header mask. The reverse proxy must preserve the original `Host` header.
  - Full backend suite: 1,367 passed, 1 existing skipped, 7,465 assertions. Pint, Larastan, and cPanel auth-origin preflight passed.
- **Dead-Ends (Do NOT Repeat):**
  - **Attempted:** Use an empty-payload `POST /livewire/update` response as proof of host-guard behavior.
  - **Reason:** Livewire itself returns 404 when the request has no component payload, independently of the host guard.
  - **Note:** Test the path-aware middleware directly and pin its presence/order before session startup.
  - **Attempted:** Trust `X-Forwarded-Host` when selecting an API host.
  - **Reason:** Symfony honors that header from a configured trusted proxy; a forged value could select the CMS host.
  - **Note:** Do not trust its header bit; preserve the original `Host` at the proxy.
- **Updated Files:**
  - Ticket-004 middleware, route/bootstrap wiring, tests, and plan — committed in `b92110c7`.
  - `instructions/memory.instructions.md` — appended this checkpoint.
- **Decisions Made:**
  - Only stateful browser auth/admin and Sanctum CSRF routes require exact CMS Origin; Filament, Livewire, and updater surfaces receive host-boundary enforcement.
  - No production DNS, environment, session-store, deployment, or push changes were made.
- **Next Action / Pending:**
  - Continue sequentially with Ticket-005, then complete the Phase 1 verification and approval gate.
  - Before production cutover, complete Tickets 012–018: explicit admin API build inputs (012), artifact receipts (013), SIPP runner migration (014), proxy/host rehearsal (015), operator-confirmed effective `SESSION_DRIVER` and source of truth (016), cookie/session runbook (017), and full host/trust matrix plus approval (018).
  - Ticket-009 handles the same-origin maintenance health handler. Keep production DNS, environment, session revocation, and deployment behind separate operator approval.

<!-- checkpoint-tail: Ticket-004 is locally committed and verified; continue sequential plan work, with production cutover gated on Tickets 012–018 and operator approval. -->

---
