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

## Session Checkpoint: 2026-10-20 — Phase 1 Verified, Phase 2 Approved

- **Active Memory Path:** `instructions/memory.instructions.md`
- **Current SDLC Phase:** Implementation; Phase 1 verified and Phase 2 approved.
- **Active Artifacts:**
  - `plan-cms-origin-isolation-2026-10-19.md` — Tickets 001–006 complete; Tickets 007–011 in progress.
  - `docs/superpowers/specs/2026-10-19-cms-origin-isolation-design.md` — user-approved; document header still notes review pending.
  - `docs/adr/0010-cms-origin-isolation.md` — accepted.
- **Achieved Milestones:**
  - Ticket-004 and its checkpoint were pushed and fast-forwarded to `master` at `d230f2db`; no deployment occurred.
  - Local commits on `feature/cms-origin-isolation`: `3fc9f6f7` (lint import order), `74d65b5a` (SIPP diagnostics), and `1ae9c3b2` (RSS/YouTube status reads).
  - SIPP ping uses POST with the existing CSRF transport. Status GETs are read-only; sync/start paths reconcile stale predecessors.
  - Phase 1 verification: backend 1,375 passed, 1 inherited skip, 7,535 assertions; frontend 1,172 passed. Full lint, typecheck, API-type check, Pint, Larastan, and auth-origin preflight passed.
  - Database migrations and SQL files are unchanged since the 1.21.7 version-bump baseline `31eba1a5`; no new SQL delta is required for these changes.
- **Dead-Ends (Do NOT Repeat):**
  - **Attempted:** Export OpenAPI against an empty SQLite schema and use the entire resulting artifact.
  - **Reason:** Unrelated schema inference drift appeared on 18 paths; the ping payload itself was unchanged.
  - **Note:** Only the verified ping GET-to-POST contract change was retained in both specs and regenerated types.
- **Updated Files:**
  - Phase 1 controllers, sync coordinator, route/client tests, API method documentation, architecture map, and plan were committed locally.
  - `instructions/memory.instructions.md` — appended this checkpoint without rewriting history.
- **Decisions Made:**
  - The user chose to complete production readiness before building a ZIP; no new distribution artifact has been produced.
  - The user approved Phase 2 and the isolated preview URL-generator approach after a local signature/host/state-invariance probe passed.
- **Next Action / Pending:**
  - Finish Tickets 007–011, verify preview/media/health/routing/CSP behavior, and obtain Phase 2 approval before Phase 3.
  - The inherited `CutoverHttpTest` skip is not a production-release waiver; release gates remain pending.
  - Keep production DNS, environment, session revocation, deployment, and further push/merge actions separately approved.

<!-- checkpoint-tail: Phase 1 is verified with three local commits; Phase 2 is approved and in progress; no production ZIP or deployment has occurred. -->

---

## Session Checkpoint: 2026-10-20 — Phase 2 Verified

- **Active Memory Path:** `instructions/memory.instructions.md`
- **Current SDLC Phase:** Implementation; Phase 2 verified, awaiting approval for Phase 3.
- **Active Artifacts:**
  - `plan-cms-origin-isolation-2026-10-19.md` — Tickets 001–011 complete; Phase 3 and the final release gate remain pending.
  - `docs/ARCHITECTURE.md` — preview, host-policy, public-media, CSP, and health regression seams mapped.
- **Achieved Milestones:**
  - Local commits: `4f9a00f8` (public preview signatures), `e0abae39` (public media), `31604247` (same-origin health), and `6affca6e` (coupled routing/CSP boundary).
  - Backend: 1,385 passed, 1 inherited skip, 7,577 assertions; Pint and Larastan passed. Frontend: 1,285 passed across 131 files; typecheck, lint, API-type, validation build, client-boundary, and ISR checks passed.
  - Secret scan passed for local fixture values only. The validation build has no release receipt and must not be packaged as a production artifact.
  - Local browser/standalone checks covered CMS document navigation, query preservation, retry recovery on both origins, strict unknown-host denial, port-bearing Host values, effective CSP, real Laravel HMAC reads, and API auth-host isolation.
  - Authoritative maintenance was tested against an isolated SQLite backend: both frontend hosts render maintenance with no-store and without translator permissions.
- **Dead-Ends (Do NOT Repeat):**
  - **Attempted:** Preserve single-host CMS behavior without restricting environment and host.
  - **Reason:** Production host collisions collapse routing and CSP trust grants onto the public origin.
  - **Note:** Shared-host mode is allowed only for non-production loopback development; production collisions fail closed.
  - **Attempted:** Build maintenance rewrites from Node's internal request URL.
  - **Reason:** The rewrite reached an unrecognized internal host and returned the restrictive 404.
  - **Note:** Use the configured role origin and explicit nontranslation CSP; frontend self-origin DNS/TLS remains a deployment prerequisite.
- **Updated Files:**
  - Backend preview signer/config/tests and frontend media, health, host-policy, proxy, CSP, and regression tests were committed on the feature branch.
  - Plan and architecture map record the approved health-alias and host-policy integration corrections.
- **Decisions Made:**
  - `/api/health` is the shared same-origin maintenance alias; `/api/public/*` remains public-host-only. Its upstream is always the configured public API.
  - CMS boundary redirects are temporary 307 and no-store; stable `www` canonicalization uses 308. No provider permission survives maintenance rewrites.
  - No production DNS, environment, sessions, deployment, push, SQL delta, or distribution ZIP was changed or produced during this phase.
- **Next Action / Pending:**
  - Obtain Phase 2 approval, then execute Tickets 012–017 for release inputs, receipts, SIPP runner, host rehearsal, operator-confirmed session driver, and cutover documentation.
  - Ticket-018 must complete real cross-origin/browser, media, TLS, upstream CSP, and final quality gates before a separately approved release/cutover.
  - The checked-in Apache CSP can intersect Next's policy; verify and align actual upstream headers during rehearsal. The inherited backend skip is not a release waiver.
  - Recheck the previously reported high-severity Dependabot alert #158 and dependency audits before declaring production readiness.

<!-- checkpoint-tail: Phase 2 is locally committed and verified; await Phase 3 approval, with no production ZIP, SQL delta, push, or deploy performed. -->

---

## Session Checkpoint: 2026-10-23 — SIPP Reconciliation Verified

- **Active Memory Path:** `instructions/memory.instructions.md`
- **Current SDLC Phase:** Implementation and review complete; production rollout pending.
- **Active Artifacts:**
  - Branch `feature/sipp-schedule-reconciliation`, commit `9e12965c` — local implementation committed.
  - `ops/SIPP-SCHEDULE-RECONCILIATION.md` — staged repair, backup and migration runbook.
  - `docs/ARCHITECTURE.md` — reconciliation and snapshot-completeness test seams recorded.
  - `plan-sipp-schedule-reconciliation.md` — removed after completed verification.
- **Achieved Milestones:**
  - Implemented shared pull/push reconciliation: one trimmed, case-insensitive case number per hearing date; changes update the same database record.
  - Complete snapshots permanently delete missing and duplicate dated records. Failed, invalid or incomplete snapshots preserve the affected date.
  - Added transactional rollback, per-date write locks, push run locking, a read-only duplicate report and a migration that refuses unresolved legacy keys.
  - Latest full backend verification: 1,468 tests, 8,039 assertions; Pint and PHPStan passed. Frontend: 1,348 tests; typecheck and lint passed.
  - Independent final review reported no new blockers; no suppressions were added.
- **Dead-Ends (Do NOT Repeat):**
  - **Attempted:** Treat an empty SIPP API response as requiring at least one page.
  - **Reason:** The real upstream emits `total=0`, `total_pages=0`, `page=1` for an empty day.
  - **Note:** Require explicit valid pagination metadata and exact totals; nonempty HTML must advertise a matching total too.
  - **Attempted:** Run local HTTP tests with the production `APP_URL` inherited from the development environment.
  - **Reason:** Host isolation returns 404 for mismatched test request hosts.
  - **Note:** Verification used the process-only `APP_URL=http://localhost` override; no environment file was changed.
- **Updated Files:**
  - SIPP repository, mapper/parser, sync service, admin import controller, guarded migration, duplicate-report command and regression tests.
  - Frontend status copy uses neutral wording for historical deactivations and new permanent deletion counts.
- **Decisions Made:**
  - User explicitly approved one schedule per case/date, permanent deletion, and source-backed staged repair rather than deletion inside a migration.
  - Preserve legacy `rows_deactivated` / `deactivated_count` wire names; new runs count hard deletions. Retain source spelling while matching case variants consistently.
  - Nonstandard accented case-code conflicts require source-backed operator correction; do not silently transliterate legacy data.
- **Next Action / Pending:**
  - Obtain separate production rollout approval and a verified backup before cleanup, deployment or migration. Reconcile duplicate dates from complete fresh snapshots, then apply the guarded unique index.
  - No production database cleanup, migration, deployment or remote push was performed. Unrelated `ops/sql/README.md` and personnel-profile SQL changes remain uncommitted and were left as-is by this session.

<!-- checkpoint-tail: SIPP reconciliation is locally committed as 9e12965c on feature/sipp-schedule-reconciliation, fully verified and reviewed; production rollout requires separate approval and backup. -->

---

## Session Checkpoint: 2026-10-24 — Date-Scoped Office Push Verified

- **Active Memory Path:** `instructions/memory.instructions.md`
- **Current SDLC Phase:** Implementation, review and documentation complete; office-PC setup pending.
- **Active Artifacts:**
  - Branch `feature/sipp-date-push-reconciliation`; implementation commits `8936b501`, `bd7a37b0`, `8c1ecf81`.
  - `docs/superpowers/specs/2026-10-24-sipp-date-push-reconciliation-design.md` — implemented and verified.
  - `ops/SIPP-PUSH.md` — office-PC prerequisites, single-date dry-run/apply and recovery guidance.
  - `plan-sipp-date-push-reconciliation-2026-10-24.md` — deleted after verification.
- **Achieved Milestones:**
  - Added `sipp:push --date=YYYY-MM-DD`: production dry run by default; `--apply` required to import that date. Existing rolling mode remains live when `--date` is omitted.
  - Captured immutable validated source rows under the synchronization lock; the date payload never re-reads mutable staging rows.
  - Refused invalid dates, contradictory flags, locked syncs and empty/failed/incomplete/conflicting snapshots. Date mode never syncs statistics.
  - Final backend suite: 1,493 tests passed, 8,132 assertions; 36 focused command/snapshot tests passed; Pint and PHPStan passed. Independent review found no blocking issues.
- **Dead-Ends (Do NOT Repeat):**
  - See the preceding checkpoint's test-host lesson: use process-only `APP_URL=http://localhost` for the whole suite, not the public or CMS production host. Both API surfaces then use the existing testing loopback allowance.
- **Updated Files:**
  - SIPP push command, sync service, snapshot value object, repository internal seam and command/snapshot tests.
  - Removed one obsolete PHPStan baseline entry after specifying the return shape; no suppressions added.
  - Operator runbooks, architecture map, documentation index and approved design.
- **Decisions Made:**
  - Prepare a dedicated PHP 8.3+ office-PC runner with its own database, never production DB credentials.
  - `--apply` fetches a fresh snapshot and has no confirmation pause after fetch; the earlier dry run is not a frozen payload.
  - Production import permanently deletes rows absent from the complete snapshot for the selected date. Empty snapshots stop for separate operator review.
  - The unique index and its SQL remain deferred until whole-table duplicate/invalid-key reports are clean and the operator approves separately.
- **Next Action / Pending:**
  - User authorized saving this checkpoint and pushing the feature branch to `origin`; remote success must be verified separately after this commit.
  - Prepare the office PC, verify backup and run a reviewed single-date dry run before any separately approved apply. No production push, migration or deployment was performed by this implementation.
  - Earlier ZIP packages predate this date-scoped feature; no replacement ZIP has been built during this implementation.
  - Leave `ops/sql/README.md` and `ops/sql/schema-v1.22.3-personnel-profiles-46f5a6b1.sql` uncommitted; these user changes are excluded from checkpoint and feature commits.

<!-- checkpoint-tail: Date-scoped SIPP office push is implemented and fully verified on feature/sipp-date-push-reconciliation; user authorized checkpoint plus Git push only, while office setup and production reconciliation remain pending. -->

---

## Session Checkpoint: 2026-10-25: SK 127 Public Redesign Verified

- **Active Memory Path:** `instructions/memory.instructions.md`
- **Current SDLC Phase:** Implementation, review and documentation complete; remote CI and release preparation pending.
- **Active Artifacts:**
  - `docs/design/mockup-sk-127.html`: approved visual reference, not production source.
  - `docs/design/sk-127-implementation-contract.md`: approved scope and data-integrity constraints.
  - `docs/design/sk-127-verification.md`: final verification evidence and content limitations.
  - `plan-sk-127-public-redesign.md`: removed after completed verification.
- **Achieved Milestones:**
  - Integrated `feature/sk-127-public-redesign` into local `master` by fast-forward.
  - Commits: `5811ccd0` (approved design evidence), `927648d3` (production frontend redesign).
  - Added separate identity/navigation, visible configured services, independent news/announcements, grouped RSS and shared detail banner/sidebar information.
  - Preserved PDF, preview, translation, signed clients and API wire contracts; no backend source changes.
  - Final frontend verification: 142 files, 1,407 tests passed; typecheck, lint, validation build, client boundary, ISR inventory, budget status and secret scan passed.
  - Browser checks covered five routes at 1440, 390 and 320 CSS pixels after schedule loading; no horizontal overflow. Menu, search, focus, contrast modes and PDF retrieval were exercised.
- **Dead-Ends (Do NOT Repeat):**
  - **Attempted:** Invoke supporting-data helpers from a client widget module in server pages.
  - **Reason:** Next.js rejects server invocation of client exports despite passing jsdom tests and typecheck.
  - **Note:** Pure helpers now live in neutral `frontend/src/lib/public-supporting.ts`; widgets import view types only.
  - **Attempted:** Verify overflow before asynchronous schedule loading finished.
  - **Reason:** The loaded empty-state action introduced delayed narrow-screen overflow.
  - **Note:** Wait for loaded content; the action now wraps and has a regression guard.
- **Updated Files:**
  - Public frame/sidebar widgets, home/detail screens, header, scoped styles, view mapping and regression tests.
  - `DESIGN.md`, `docs/ARCHITECTURE.md` and design/verification artifacts.
- **Decisions Made:**
  - Follow the approved Lampiran II direction with template red `#9a2109`; never copy prototype stubs or invent institutional data.
  - Reuse the Homepage Payload already fetched by detail pages. Preserve the legacy mapper's six-link default while production explicitly requests all links.
  - Browser verification used a disposable migrated SQLite copy and process-only environment overrides, not migrations on the original database. Verification servers were stopped afterward.
- **Next Action / Pending:**
  - Obtain explicit approval before `git push origin master`, then verify CI for the pushed commit.
  - `VERSION` remains `1.22.3`; no release tag, replacement package, GitHub release or deployment was created.
  - Validation output is not a release artifact. Release workflow requires backend/frontend CI, protected `production-release` approval and live-backend signed builds without `CI_ALLOW_EMPTY_CMS_PRERENDER`.
  - Backend returns at most five news records per category; the UI supports six without inventing a sixth.
  - WBK/WBBM, PT RSS, signed survey documents and accessible-video content remain institutional dependencies, not completed compliance claims.
  - Keep unrelated `ops/sql/README.md` and `ops/sql/schema-v1.22.3-personnel-profiles-46f5a6b1.sql` excluded from checkpoint/release commits; their fingerprints remain unchanged.

<!-- checkpoint-tail: SK 127 redesign is verified and integrated locally at 927648d3; Git push, remote CI, release packaging and production deployment remain separately gated. -->

---

## Session Checkpoint: 2026-10-26: Homepage Slider Plan Audit Remediation

- **Active Memory Path:** `instructions/memory.instructions.md`
- **Current SDLC Phase:** Planning revision complete; pre-execution checkpoint pending.
- **Active Artifacts:**
  - `spec/spec-feature-homepage-slider.md`: approved upstream feature contract, unchanged in this session.
  - `plan/homepage-slider.md`: version 1.2, committed on local `main` as `505d5a64` (`docs(slider): close OpenAPI and quality verification gaps`).
- **Achieved Milestones:**
  - Added packet 1H for generated backend OpenAPI documentation, schema assertions and reproducible export drift checks; packets 2A/3A refresh documentation with subsequent API changes.
  - Made backend full-suite line coverage >=75% explicit through `php artisan test --coverage --min=75`, with an 85% target.
  - Added dependency audits, security boundary evidence, and timed backend Unit-suite verification: wall time <30.0s, target <10.0s, without coverage overhead.
  - Preserved all 89 previous unchecked task headers and the five sequential vertical slices; added verification tasks without application implementation.
  - Read-only reviewer follow-up found no remaining concrete blockers. Structural checks and `git diff --check` passed; no application tests were run for this documentation-only revision.
- **Dead-Ends (Do NOT Repeat):**
  - Markdownlint is unavailable in this environment. Structural and whitespace checks are not a markdownlint PASS.
  - Graphify query returned weak, truncated matches for quality gates; direct CI/manifests/script inspection established the recorded facts.
- **Updated Files:**
  - `plan/homepage-slider.md`: OpenAPI, coverage, security/SLA, delegation and integration verification requirements.
  - `instructions/memory.instructions.md`: this user-authorized append-only checkpoint.
- **Decisions Made:**
  - Existing backend CI uses `--min=71`; it cannot substitute for the plan's stricter 75% SQLite full-suite delivery evidence. Existing MySQL CI and migration/FK checks remain required, without claiming that their 71% gate proves 75% coverage.
  - Existing frontend coverage configuration uses a 20% line threshold; the contractual 75% line floor still applies. Actual baseline coverage was not measured in this session. Below-floor results remain BLOCKED pending separately approved remediation, never waived or expanded into unrelated coverage work.
  - ADR-002 rejects frontend codegen, but current frontend CI checks tracked generated types and the frontend manifest includes generation tooling. Run the existing check, record results, and obtain an explicit policy decision before affected generated-artifact edits. Do not remove gates, adopt generated imports, or amend the ADR under this feature plan.
  - OpenAPI regeneration belongs to builder inline using the canonical Composer script and a disposable file-backed SQLite export environment. No manual generated-JSON conflict resolution or production migration is authorized.
  - No separate slider audit report was supplied or found under `docs/`; no unseen report was marked resolved. Projected plan readiness is a self-assessment of 93/100, not implementation verification or independent approval.
- **Next Action / Pending:**
  - Open a new session and run `/tdd-clarify` against `plan/homepage-slider.md`, referencing `spec/spec-feature-homepage-slider.md`.
  - After approval, switch to builder and use `/tdd-write-code` on `feature/homepage-slider` from the committed planning base.
  - Establish actual coverage, SLA, dependency audit and drift baselines before application changes. Resolve any required policy decision before affected edits; do not declare completion with failed or blocked delivery gates.
  - No source changes, push, release, deployment or production data changes occurred. Checkpoint persistence does not authorize those actions.

<!-- checkpoint-tail: Homepage slider plan v1.2 is committed on local main at 505d5a64 with OpenAPI drift, 75% backend coverage, security and Unit SLA gates; pre-execution clarification and actual implementation verification remain pending. -->

---

## Session Checkpoint: 2026-10-26: Homepage Slider Clarification

- **Active Memory Path:** `instructions/memory.instructions.md`
- **Current SDLC Phase:** Clarification finalized; plan revision pending before implementation.
- **Active Artifacts:**
  - `spec/spec-feature-homepage-slider.md`: upstream specification, unchanged by clarification.
  - `plan/homepage-slider.md`: version 1.2; session decisions not yet incorporated.
  - `docs/audit/clarification-report-homepage-slider-2026-10-26.md`: iteration 1, readiness 90/100, finalized after explicit user PROCEED.
- **Achieved Milestones:**
  - Resolved the baseline coverage stop condition and fail-closed PNG/WebP animation eligibility through explicit user choices.
  - Saved the clarification report and this append-only checkpoint with user authorization.
  - No application code, specification, or implementation plan was changed; no tests or terminal commands were executed.
- **Dead-Ends (Do NOT Repeat):**
  - None newly established. Inspection feasibility and actual coverage remain unverified.
- **Updated Files:**
  - `docs/audit/clarification-report-homepage-slider-2026-10-26.md`: decisions, test seams, auto-resolved details, and handoff.
  - `instructions/memory.instructions.md`: appended this checkpoint without changing earlier entries.
- **Decisions Made:**
  - C-01, user option A: if either backend or frontend baseline line coverage is below 75%, stop before Slice 1. Resume only after separately approved remediation meets the gate.
  - C-02, user option A: accept PNG/WebP selection only when inspection confirms a static image. Reject animation or indeterminate status. JPEG retains ordinary image validation.
  - After PROCEED, auto-resolved minor details: use existing 422 field errors without partial writes; escalate missing inspection capability rather than adding unauthorized dependencies; correct 2A/3A packet impact for OpenAPI work; preserve ADR-002 escalation boundaries.
  - Readiness 90/100 assesses clarified requirements, not passing implementation or authorization to waive delivery gates.
- **Next Action / Pending:**
  - Use `/tdd-plan-tasks` with the plan, specification, and saved clarification report to incorporate C-01/C-02 and packet-impact corrections without discarding unchecked tasks.
  - Verify the revised artifact before `/tdd-write-code`; establish actual baselines and inspection capability before claiming execution readiness.
  - No commit, push, release, deployment, production migration, or code implementation is authorized by checkpoint persistence.

<!-- checkpoint-tail: Homepage slider clarification finalized at 90/100; stop before Slice 1 on baseline coverage below 75% and reject PNG/WebP without confirmed static status; plan incorporation and implementation verification remain pending. -->

---

## Session Checkpoint: 2026-10-26: Homepage Slider Plan v1.3

- **Active Memory Path:** `instructions/memory.instructions.md`
- **Current SDLC Phase:** Planning remediation complete; user requested implementation, starting with Step 0 gates.
- **Active Artifacts:**
  - `spec/spec-feature-homepage-slider.md`: unchanged upstream contract.
  - `plan/homepage-slider.md`: version 1.3, uncommitted on `feature/homepage-slider`.
  - `docs/audit/clarification-report-homepage-slider-2026-10-26.md`: document-level remediation marked resolved; original assessment retained.
- **Achieved Milestones:**
  - Incorporated C-01 start gate and C-02 confirmed-static PNG/WebP rule, with capability escalation and 422/no-write tests planned.
  - Split 2A documentation into dependent 2A-doc; corrected 3A to five files and bounded optional documentation annotations.
  - Retained all 103 original unchecked task headers and five vertical slices; the revised plan has 111 unchecked tasks.
  - `git diff --check` and structural checks passed. Markdownlint was unavailable. No application tests or coverage measurements were run during plan revision.
- **Dead-Ends (Do NOT Repeat):**
  - Do not confuse author readiness scores or structural documentation checks with passing implementation gates.
- **Updated Files:**
  - `plan/homepage-slider.md`: version 1.3 remediation.
  - `docs/audit/clarification-report-homepage-slider-2026-10-26.md`: remediation status with author self-assessment.
  - `instructions/memory.instructions.md`: this user-authorized append-only checkpoint.
- **Decisions Made:**
  - Projected author readiness is 95/100 (38/40 completeness, 29/30 clarity, 28/30 alignment), not independent approval or runtime evidence.
  - The user requested saving memory before proceeding to implementation. Begin with Step 0, not application code.
  - C-01 remains binding: if either full-suite baseline line coverage is below 75%, stop before Slice 1 for separately approved remediation. Missing measurements are BLOCKED.
  - C-02 capability remains unverified. Do not assume metadata, decoder availability, or MIME checks establish static PNG/WebP content.
- **Next Action / Pending:**
  - Preserve existing uncommitted documentation and record baseline HEAD/status. Follow the implementation plan's planning-artifact commit prerequisite before application edits.
  - Establish full backend/frontend coverage and other Step 0 baselines safely. Stop on a failed start gate rather than expanding scope or weakening thresholds.
  - No application code, commit, push, deployment, production migration, or release occurred during plan revision.

<!-- checkpoint-tail: Plan v1.3 incorporates C-01/C-02 and packet sizing on feature/homepage-slider; user requested memory first then implementation, which must start with actual Step 0 gates before any application changes. -->

---

## Session Checkpoint: 2026-10-26: Homepage Slider Step 0 Blocked

- **Active Memory Path:** `instructions/memory.instructions.md`
- **Current SDLC Phase:** Implementation preflight; stopped before Slice 1.
- **Active Artifacts:**
  - `plan/homepage-slider.md`: v1.3 with baseline HEAD/status and C-01 checked; remaining incomplete gates unchecked.
  - `plan/homepage-slider-verification.md`: measured baseline results, audit findings, tooling recovery, and C-02 evidence.
  - Branch `feature/homepage-slider`, HEAD `505d5a64da78fd09045cdc706e143dd22dccc296`; documentation remains uncommitted.
- **Achieved Milestones:**
  - Frontend: 145 test files, 1,433 tests passed; V8 line coverage 77.37%, branch coverage 68.08%; exit 0. The 75% line floor passes; 80% line and 75% branch targets are missed.
  - Backend: 1,516 tests, 8,209 assertions passed with PCOV; line coverage 87.4%, exit 0. Both the 75% floor and 85% target pass.
  - Backend Unit suite with PCOV disabled: 186 tests, 570 assertions passed; wall time 4.40s, meeting the <10s target and <30s floor.
  - Existing frontend API-type check passed. Backend export drift, MySQL, build, browser, lint and typecheck were not verified during this preflight.
- **Dead-Ends (Do NOT Repeat):**
  - Backend coverage exceeded the initial 120s timeout, then completed tests but exhausted Artisan's default 128 MB memory while loading the coverage report. After the mandatory loop-breaker, source inspection established the report-load cause. A full rerun with parent `php -d memory_limit=1G -d pcov.enabled=1 artisan test --coverage --min=75` passed without editing configuration or thresholds.
- **Updated Files:**
  - `plan/homepage-slider-verification.md`: new preflight evidence report.
  - `plan/homepage-slider.md`: recorded partial Step 0 completion and blockers.
  - `instructions/memory.instructions.md`: saved this execution checkpoint following the user's memory-and-implementation request.
- **Decisions Made:**
  - C-01 passes on measured baseline coverage; it is not the current blocker.
  - npm audit fails: full dependency tree has five moderate, four high, one critical; production tree has one critical affecting Next.js 16.3.8. Composer audit exits 1 with three advisories, two with unknown severity. These are registry-reported findings, not an independent exploitability assessment.
  - C-02 remains BLOCKED: the inspected MediaFile/upload seams only establish MIME/storage metadata, and no authoritative static PNG/WebP inspection seam was found in backend application code. Imagick is not loaded. Do not equate these observations with proof that all vendor capabilities are absent.
  - No application code, feature tests, package/lockfile changes, commit, push, release, deployment, or production migration was performed.
- **Next Action / Pending:**
  - Obtain separately approved dependency-security remediation; do not run automatic fixes or expand slider scope silently.
  - Obtain an explicit feasibility/scope decision for a bounded PNG/WebP inspection seam and its test/file impact, or verify a suitable existing seam before application edits.
  - Obtain explicit permission before committing the pending planning artifacts; then recheck relevant baselines and resume TDD only after required gates are satisfied.

<!-- checkpoint-tail: Slider implementation stopped before Slice 1: coverage floors pass (backend 87.4%, frontend 77.37%) but audits fail and confirmed-static PNG/WebP inspection is not established; evidence saved in plan/homepage-slider-verification.md, no application changes. -->

---

## Session Checkpoint: 2026-10-26: Homepage Slider Packet 1C Complete

- **Active Memory Path:** `instructions/memory.instructions.md`
- **Current SDLC Phase:** Implementation; Packets 1A through 1C complete.
- **Active Artifacts:**
  - `spec/spec-feature-homepage-slider.md`: approved contract.
  - `plan/homepage-slider.md`: approved sequential execution on `feature/homepage-slider`.
  - `plan/homepage-slider-verification.md`: measured verification evidence.
- **Achieved Milestones:**
  - Dependency remediation and C-02 scope approval resolved the earlier Step 0 blockers. The bounded pure-PHP inspector rejects animated or indeterminate PNG/WebP containers.
  - Packet 1B committed as `e7519cf1`; Packet 1A rollback/reapply and persistence follow-up committed as `9e716dcb`.
  - Packet 1C committed locally as `05a224ba`: signed homepage slider section, eligible active media filtering, stable ordering, audit/cache observer registration, and public/admin wire types.
  - Latest backend suite: 1,557 tests / 8,450 assertions passed. Contract and snapshot checks: 22 tests / 472 assertions passed. Pint, PHPStan with `--memory-limit=1G`, frontend typecheck, and whitespace checks passed. Graphify refreshed; code worktree was clean after commit.
- **Dead-Ends (Do NOT Repeat):**
  - Public storage has `throw=false`; a failed `get()` can return `null`, not throw. Validation now guards this and returns 422 instead of 500.
  - New model instances need matching model defaults to serialize omitted database-default fields correctly before reload.
- **Updated Files:**
  - Homepage slider model, admin request/controller/resource/routes/tests, public homepage service/provider/contracts, and frontend public/admin types are committed.
  - Plan and verification evidence track completed packets and remaining integration gates.
- **Decisions Made:**
  - Public wire uses `image_url`; client boundary keeps `homepage_slider` and mapped `homepageSlider` optional for rolling deployment.
  - Defaults before settings rows exist: autoplay false, interval 6,000 ms. Do not change global cache policy.
  - Media restoration invalidation and reference protection remain Packet 4A; UI and autoplay behavior remain later packets.
- **Next Action / Pending:**
  - User authorized saving this checkpoint and continuing Packet 1D with tests first: null/missing section defaults, media-origin resolution, preserved alt/CTA, and unsafe legacy URL rejection.
  - Packet 1D edits only the dedicated mapper/test and homepage composition, plus required evidence/architecture documentation.
  - Later coverage, OpenAPI, build, browser, and integrated gates remain required. No remote push, release, deployment, or production migration is authorized.

<!-- checkpoint-tail: Homepage slider 1A-1C are locally committed through 05a224ba and verified; user authorized checkpoint persistence and Packet 1D TDD mapping next, with no push. -->

---

## Session Checkpoint: 2026-10-26: Homepage Slider Packet 1E Complete

- **Active Memory Path:** `instructions/memory.instructions.md`
- **Current SDLC Phase:** Implementation; Packets 1A through 1E complete.
- **Active Artifacts:**
  - `spec/spec-feature-homepage-slider.md`: approved feature contract.
  - `plan/homepage-slider.md` and `plan/homepage-slider-verification.md`: packet status and measured evidence.
  - Branch `feature/homepage-slider`: Packet 1D commit `be42d53d`, Packet 1E commit `3dc8fdc2`.
- **Achieved Milestones:**
  - Added rollout-safe mapping, public-media origin resolution, safe CTA pairing, and optional homepage composition.
  - Added the static first slide between the unchanged banner and services. Desktop uses layout B; below 760px, text stacks below the image. Controls, timers, and image-error recovery remain later packets.
  - Final frontend verification: 152 files / 1,512 tests passed; typecheck, lint, validation build, client-boundary, and ISR checks passed. Secret scan passed for the locally configured signing values after Next env loading; this is not production-release verification.
  - Browser QA used a disposable SQLite backend with real signed reads and labeled fixture text. Checked 375/1440px, all four contrast modes, keyboard same-tab CTA navigation, one h1/banner, no overflow, and zero runtime/console errors. Stress checks passed at 375/759/760/1440px with maximum-length text at 200% scale.
  - Independent reviewer returned SHIP at Packet 1E scope. Temporary servers stopped; code worktree was clean after commit. No push or deployment occurred.
- **Dead-Ends (Do NOT Repeat):**
  - Absolutely positioning the overlay inside an overflow-hidden image frame clips long text. Shared-cell grid stacking keeps the panel in-flow and lets the slide grow.
  - Amber focus on the red panel measured only 1.79:1; the light outline now measures at least 8.65:1. Yellow-black mode retains its readable inherited CTA styling.
  - Browser fixture processes must override the public-disk root as well as DB configuration; inheriting the cPanel path caused a temporary 503. No `.env` edit was needed.
  - The secret scanner does not load env files itself. Load the same local production-mode env as Next before scanning; never claim an empty-environment scan passed.
- **Updated Files:**
  - Dedicated slider mapper/tests, public component/CSS/tests, and surgical home composition updates are committed.
  - `DESIGN.md`, `docs/ARCHITECTURE.md`, plan evidence, and Next-generated frontend agent heading reflect the new optional section.
- **Decisions Made:**
  - The user chose antislop during implementation for this session. Preserve the established court design; no redesign or new assets.
  - Packet 1F owns only the create editor, its test, and new-page wrapper. The list/navigation and integrated create-to-public browser proof remain Packet 1G.
- **Next Action / Pending:**
  - User authorized saving this checkpoint and continuing Packet 1F with RED tests for shared-media selection, editable alt, required fields, activation, inline failures, retained input, and duplicate-submit prevention.
  - Reuse existing form/dirty hooks, JSON admin transport, and shared Media Library browser without altering those shared modules.
  - Later full coverage, OpenAPI, collection controls, playback, reference protection, and release gates remain open. No remote push, release, production migration, or deployment is authorized.

<!-- checkpoint-tail: Homepage slider 1A-1E are locally committed through 3dc8fdc2 and verified; user authorized checkpoint persistence and Packet 1F CMS-create TDD work next, with no push. -->

---

## Session Checkpoint: 2026-10-28: Personnel Profile Dossier Redesign Shipped and Packaged

- **Active Memory Path:** `instructions/memory.instructions.md`
- **Current SDLC Phase:** Implementation, verification, and packaging complete; deployment pending operator approval.
- **Active Artifacts:**
  - Branch `feature/personnel-profile-dossier`, commit `2c7a5616` — pushed to origin, local and remote identical.
  - `web-cms-backend-cpanel.zip` + `.sha256` (22.2 MiB, sha256 `6aad3393...678bf9`) at repo root.
  - `web-cms-frontend-cpanel.zip` + `.sha256` (62.4 MiB, sha256 `0e033458...59a0eca`) at repo root.
  - `VERSION` remains `1.22.3`; no version bump, tag, or release workflow run for this feature.
- **Achieved Milestones:**
  - Applied the user-approved screenshot "Design B" (Profil dossier) to personnel-profile create/edit: maroon identity panel left, data/settings/actions right, live identity preview and status badge, radio-card Kategori.
  - Verified via TDD: focused suite 20 tests; full frontend 1,623 tests, coverage 78.75% lines; typecheck, lint, client-boundary, ISR, budget checks passed.
  - Browser QA at 320–1440px: zero overflow (fixed shadcn Input `w-full` on sr-only file input), native radio keyboard, required-photo validation message on visible alert with focus moved to Unggah Foto, 3:4 cover crop of landscape sources confirmed.
  - Reviewer audit findings closed: long-name wrapping (`overflow-wrap: anywhere`), visible required-photo error that clears on photo selection, contrast-mode-stable intrinsic panel tokens, error text contrast raised above 4.5:1.
  - Backend Unit 186 passed pre-push; full backend suite 1,631 passed / 9,145 assertions during packaging.
  - Built release ZIPs: backend via `composer install --no-dev` in isolated staging; frontend via **Linux amd64 Docker build** (`node:22-bookworm-slim`, commit-archived tree) after the first macOS build was rejected for shipping a darwin sharp binary.
  - Verified packages: checksums match sidecars, forbidden-file guard clean, root closure backend/frontend only, backend vendor production-only, no `public/storage` fixture files, no SQLite, no `.env`/secrets (scan-secrets clean on both archives), browser receipt pinned to production origins (`api.admin…/api/v1`, media `api.pn-tanahgrogot.go.id`).
  - Linux standalone boot smoke in container: `/cms/login` 200 with a 200 static chunk.
- **Dead-Ends (Do NOT Repeat):**
  - **Attempted:** Package the frontend ZIP from a macOS `build:release` output.
  - **Reason:** Standalone shipped `sharp-darwin-arm64/*.node`, unusable on cPanel Linux.
  - **Note:** Release frontend builds for packaging must run on linux/amd64 (Docker `--platform linux/amd64`) with `npm ci` + `npm run build:release` inside the container; verify `*.node` natives are `linux-x64` only before upload.
  - **Attempted:** Rely on the split-packager script's default frontend source.
  - **Reason:** `cpanel-split-packages.py` reads `frontend/.next` from the working tree, not an external build root.
  - **Note:** For a Docker-built tree, replicate the script's staging steps pointing at the container build root, then verify the receipt with the guard script plus the five release-origin env exports.
  - **Attempted:** Boot-smoke the validation artifact from `build:validation`.
  - **Reason:** Its baked CSP does not allow the loopback API and it is not releasable.
  - **Note:** Runtime smoke must use the production release build with explicit origin env vars.
  - **Attempted:** Native `<Input type="file" className="sr-only">` for the hidden required file input.
  - **Reason:** The `w-full` utility beat the sr-only width and stretched the box to viewport width (scrollWidth 1828 at 1440).
  - **Note:** Use a native input with a 1px absolute sr-only recipe in the CSS module and never add width utilities to it.
- **Updated Files:**
  - `frontend/src/components/cms/personnel-profile-editor.tsx`, `.module.css` (new), `.test.tsx` — committed in `2c7a5616`.
  - Root-level `web-cms-backend-cpanel.zip(.sha256)` and `web-cms-frontend-cpanel.zip(.sha256)` — generated, untracked, not committed.
  - `instructions/memory.instructions.md` — this checkpoint.
- **Decisions Made:**
  - User chose antislop "during" mode for the design session; screenshot is visual authority; mockup-only chrome (comparison toolbar, simulation copy, fixture names) was deliberately excluded from production UI.
  - Keep API/FormData/upload/media-picker contracts byte-identical; redesign is presentation-only.
  - JSdom cannot satisfy a required file input via `user.upload`; submit-path tests use `fireEvent.submit` / library-pick patterns consistent with existing suites.
  - Packaging guard: refuse overwriting existing ZIP targets; the first (rejected) frontend ZIP was explicitly rebuilt and overwritten after the darwin-binary defect was found and reported.
- **Next Action / Pending:**
  - Operator decision on uploading the ZIPs to cPanel; extraction, `.env`, and migration remain separate approved steps (see ops/CPANEL_DEPLOYMENT.md).
  - Version bump/tag/release-workflow run remains open if this feature should ride a formal release.
  - Unrelated leftovers preserved untouched: untracked `database-updated.sql`, `plan/` (slider/profile-presentation plans), and the pre-existing homepage-slider work.

<!-- checkpoint-tail: Design B dossier redesign committed (2c7a5616) and pushed; cPanel backend+frontend ZIPs built (frontend from Linux amd64 Docker build) and fully verified; deployment, migration, and release/tag remain operator-gated. -->

---

## Session Checkpoint: 2026-12-17: Six-Item Public Homepage Topics and Post Detail Sidebar

- **Active Memory Path:** `instructions/memory.instructions.md`
- **Current SDLC Phase:** TDD implementation and local verification complete; pushing to `master`, awaiting CI, and deploying backend + frontend to cPanel.
- **Active Artifacts:**
  - Branch `master`, commit `1224064f` (parent `8a2b948e`).
  - Seven scoped files:
    - `backend/app/Services/HomepageService.php`
    - `backend/tests/Feature/HomepageSectionBuildersTest.php`
    - `frontend/src/lib/cms-mappers/posts.ts`
    - `frontend/src/lib/cms-mappers/posts.test.ts`
    - `frontend/src/app/(public)/_shared/create-post-detail-page.tsx`
    - `frontend/src/app/(public)/_shared/create-post-detail-page.test.tsx`
    - `frontend/src/components/home-tabs.test.tsx`
- **Achieved Milestones:**
  - `HomepageService::latestPosts()` default limit increased from 5 to 6 with deterministic `->orderByDesc('id')` tie-breaker for `berita`, `kegiatan`, `pengumuman`, and `relaas`.
  - `posts.ts` `sidebarLatestItems` slice increased from 5 to 6 (excluding current post by `slug`).
  - `create-post-detail-page.tsx` fetches `getPosts(routeCategory)` in parallel with `getPost(slug)` and `getHomepage()`, with cross-category refetch when `postCategory !== routeCategory`.
  - Verified via strict RED→GREEN TDD: Backend PHPUnit 1,807 passed (10,301 assertions), Pint clean, PHPStan 297/297 clean; Frontend Vitest 185 files / 1,909 passed, typecheck 0 errors, lint 0 errors, client-boundary OK (170 files), Floor-Guard clean.
- **Dead-Ends (Do NOT Repeat):**
  - **Attempted:** Exclude current post in sidebar using `id` or uncategorized `getPosts()`.
  - **Reason:** In `posts.test.ts`, `sidebarPost(slug)` sets `id: slug.length`, so distinct slugs of equal length share `id`; also, uncategorized `getPosts()` can starve same-category sidebar items when newer posts exist in other categories.
  - **Note:** Always exclude the current post by `slug` (`item.slug !== post.slug`) and fetch category-scoped posts via `getPosts(routeCategory)` (with fallback to `postCategory`).
- **Updated Files:**
  - `backend/app/Services/HomepageService.php`, `backend/tests/Feature/HomepageSectionBuildersTest.php`, `frontend/src/lib/cms-mappers/posts.ts`, `frontend/src/lib/cms-mappers/posts.test.ts`, `frontend/src/app/(public)/_shared/create-post-detail-page.tsx`, `frontend/src/app/(public)/_shared/create-post-detail-page.test.tsx`, `frontend/src/components/home-tabs.test.tsx` — committed in `1224064f`.
  - `instructions/memory.instructions.md` — this checkpoint.
- **Decisions Made:**
  - Shipped via strict TDD while keeping public archive pagination at 12 cards (`8a2b948e`).
  - Surgical single-file backend deploy (`HomepageService.php`) precedes the frontend production build so live `/` prerendering receives the 6-item `latest_topics` payload; frontend deploys as a slim transport ZIP (`server.js` + `.next/*`) once `node_modules/`, `public/`, and `package.json` match the live `331a7868` build byte-for-byte.
- **Next Action / Pending:**
  - Push `master` to origin and verify both **Backend CI** and **Frontend CI** pass green on GitHub Actions.
  - Execute surgical backend deploy (`HomepageService.php`) + cache invalidation (`homepage:payload`), build frontend release + slim ZIP, rehearse under both `ZipArchive` and `DEPLOY_NO_ZIPARCHIVE=1`, deploy to all three cPanel roots, verify live 6-item homepage & detail sidebar + warm crawl, and clean up server helpers.

<!-- checkpoint-tail: Six-item homepage topics and category-scoped detail sidebar committed in 1224064f (1807 backend + 1909 frontend tests green); checkpoint recorded; proceeding to push, CI verification, and cPanel deploy. -->

---

## Session Checkpoint: 2026-12-21: Public Post Detail Timeout Recovery Deployed & Verified

- **Active Memory Path:** `instructions/memory.instructions.md`
- **Current SDLC Phase:** Production deployment and 15-minute post-deploy verification complete; follow-up Cloudflare/legacy-domain incident investigation complete (read-only).
- **Active Artifacts:**
  - Branch `master`, commit `158827a1` (`HEAD` == `origin/master`, clean code tree).
  - `plan-bugfix-public-post-timeout.md` — bugfix acceptance criteria, verification evidence, and rollback plan.
  - `dist/web-cms-frontend-slim-20261221-158827a1.zip` (+ `.sha256`) — deployed release package (`BUILD_ID: eJ3A6KyNvO2IoFg8dVPF1`).
  - `dist/web-cms-frontend-slim-20261221-e65cb0e7.zip` (+ `.sha256`) and server backup `/home/pntanahf/cms-timeout-backup-158827a1` (`BUILD_ID: OxiQEgW2eINByuaMBRXqK`) — rollback artifacts.
- **Achieved Milestones:**
  - Investigated HTTP 500 on `/artikel/pilar-hukum-perikatan-memahami-fungsi-dan-pentingnya-pasal-1338-kuhperdata` (post 977); confirmed Next.js exhausted its 12s signed detail budget while Cloudflare returned HTTP 522 (`originResponseStatus=0`) from `SIN`.
  - Implemented explicit `ETIMEDOUT` transport classification and bounded fresh-category-listing fallback on timeout/522 (30s Next data TTL and remaining 300s Cloudflare edge TTL, preserving 404/auth/draft/detail precedence without caching substitute detail payloads).
  - Verified locally and in CI: 1,989 frontend tests, 1,829 backend tests (SQLite + MySQL), typecheck, lint, ISR manifest, secret scan, and 11 cold-render standalone HTTP scenarios.
  - Deployed frontend `158827a1` to all 3 cPanel roots (`web-cms/frontend`, `new.pn-tanahgrogot.go.id`, `api.pn-tanahgrogot.go.id`) on 2026-12-21T08:55:50Z with 3/3 worker restarts, 0 helper PHP files remaining, and SSH tunnel closed.
  - Production verification: warm crawl 111/111 OK (slowest 3,404 ms), 48/48 JS/CSS assets matched release package, content/category checks passed, 15-minute monitoring 80/80 HTTP 200 (85/85 including final live probe at 09:15:37Z), Cloudflare 20-minute post-deploy window showed 0 visitor 500/522 across all four CMS hosts.
  - Completed separate read-only investigation of `POST /wp-json/tg-sipp/v1/push` HTTP 522s: traced root cause to hosting-layer TCP drops on Cloudflare `SIN` egress IPs under unmitigated `/wp-login.php` brute-force traffic (`4,745` 522s in 24h on shared cPanel origin).
- **Dead-Ends (Do NOT Repeat):**
  - **Attempted:** Treating HTTP 522 (`originResponseStatus=0`) on post 977 or `tg-sipp/v1/push` as a slow PHP/Laravel handler failure.
  - **Reason:** Laravel, PHP error, and LiteSpeed logs had no matching errors, static assets (`.js`/`.png`/`.gif`) on `SIN` showed identical 522s, and successful `tg-sipp/v1/push` requests completed in P50 1.71s.
  - **Note:** `originResponseStatus=0` with ~19.5s timeout indicates TCP handshake drops before the web server accepts the connection (origin firewall/rate-limit against Cloudflare edge IPs).
  - **Attempted:** Counting Cloudflare `edge=504, origin=0` totals as visitor errors.
  - **Reason:** All 4,852 zone-wide 504s in the 24h window came from Cloudflare internal `nginx-ssl early hints` (3,384) and `fl2 early hints` (1,468) probes.
- **Updated Files:**
  - `frontend/src/lib/cms-transport.ts`, `cms-transport.test.ts`, `cms-client.ts`, `cms-client.test.ts`, `frontend/src/app/(public)/_shared/create-post-detail-page.tsx`, `create-post-detail-page.test.tsx`, `plan-bugfix-public-post-timeout.md` — committed in `158827a1`.
  - `.agent/memory/episodic/AGENT_LEARNINGS.jsonl` — logged deploy entry (`importance: 8`).
  - `instructions/memory.instructions.md` — appended this checkpoint (uncommitted).
- **Decisions Made:**
  - Keep backend, database, media, and server configuration unchanged for `158827a1`.
  - Do not modify Cloudflare WAF rules, cPanel firewall/settings, or legacy WordPress without explicit separate operator approval.
- **Next Action / Pending:**
  - Decide whether to commit the `instructions/memory.instructions.md` checkpoint update.
  - Decide whether to apply Cloudflare Custom WAF rules for `/wp-login.php` & `/xmlrpc.php` on legacy hosts and request Cloudflare IP allowlisting from cPanel hosting support.
  - Optionally verify the new CMS SIPP push runner (`192.168.5.14` / `/cms/dashboard/sipp-schedules`), as public schedules last showed `updated_at: 2026-12-17T22:00:30Z` and no `/api/v1/admin/sipp-schedules/import` requests appeared in Cloudflare Analytics over the past 7 days.

<!-- checkpoint-tail: Frontend post-timeout recovery (158827a1, BUILD_ID eJ3A6KyNvO2IoFg8dVPF1) is live and verified across 3 cPanel roots (85/85 HTTP 200, 0 visitor 5xx); separate tg-sipp 522 root cause traced to shared-origin TCP drops on Cloudflare SIN egress IPs under unmitigated wp-login brute force; remediation awaits approval. -->

---
