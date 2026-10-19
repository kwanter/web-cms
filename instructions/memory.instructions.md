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
