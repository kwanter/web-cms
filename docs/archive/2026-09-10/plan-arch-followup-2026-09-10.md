# Plan — Architecture Audit Follow-up (2026-09-10)

> **EXECUTED 2026-09-10, pushed as `009bdd8..f15ae1b`, Backend + Frontend CI green
> (runs 34444475425 / 34444475482).** Commit map:
> T1 `e46969d` · T2 `5174878` · T3 `2c6a687` · T4 `0547643` · T5 `5512a31` ·
> T6 `c971711` · T7 `f15ae1b`; plan doc committed separately as `a1e1a0f`.
> Verification at push: backend 1008 passed / 1 pre-existing skip + pint + phpstan
> clean (1G memory flag required locally); frontend lint/typecheck/413 tests +
> check:client-boundary + check:isr-manifest green. Plan deviations: T1 docs went
> to `ops/DEPLOYMENT.md` (the real home of the heartbeat vars) instead of
> `ops/ENVIRONMENT.md`; T4 additionally widened `ApiAuthor` to the full
> PublicUserResource shape (verified against PublicPostContractTest; zero
> consumers) and left the public/admin post-media mirror subsets as a recorded
> follow-up; T3 added the previously-missing last-admin guard tests (exercised
> past RequireAdminRole via withoutMiddleware — the guard is defense in depth);
> T7 pinned the `{media_file}` vs `{mediaFile}` parameter split on media-files.
> Decision items D1–D3 remain operator-owned. Not done: `bun run build:release`
> (not part of this plan's verification surface).

**Source:** in-chat architecture audit at master `009bdd8` (three read-only explorations
backend/frontend/updater-infra, cross-checked against the 2026-08-25 review baseline and
`docs/audit-2026-09-05/`). Scope: only findings from that audit. This plan does not reopen
anything sealed by an ADR or parked by an operator decision (see Out of scope).

**Corrections to the audit, verified while writing this plan:**

- "V1 retirement unexecuted" was stale. V1 is already removed (AGENTS.md: "V1 removed; only
  V2 remains"); the 12,955-LOC ratchet matches the current tree. The ~1,274 LOC of top-level
  `packages/updater/src/*.php` files are V2-shared infrastructure (verifier, downloader,
  installer, rollback manager), inside the ADR-001 seal. Dead-on-target fragments within them
  (e.g. `RollbackManager.php:105` `systemctl restart`, unreachable on cPanel) stay untouched.
- `visitor-tracker.tsx:28` does NOT swallow its fetch rejection — it has `.catch()` with a
  sessionStorage rollback and dev-only debug log. Dropped from task list.
- `release.yml` `workflow_dispatch` already requires an explicit `version` input and defaults
  `draft: true` / `prerelease: true`. The untagged-version risk only materializes if an
  operator overrides `draft=false` on a dispatch. Task T6 is therefore a guard, not a fix.

## Objective

Close every actionable finding from the 2026-09-10 audit that does not require an operator
decision, in value-per-risk order, each as one small revertible commit. Outcome: sync failures
are visible in logs/monitoring, the remaining raw-fetch straggler classifies failures honestly,
role checks have one spelling, the type mirrors stop drifting, ADR-003's dangling ADR-004
reference resolves, and dispatch-releases can't silently publish untagged.

## Assumptions and constraints

- Solo operator, direct-push to master; each task lands as its own commit with full local
  verification before push (pre-push hook re-runs suites).
- Updater is sealed (ADR-001, LOC ratchet 12,955): no edits under `packages/updater/src/`.
- Wire types are hand-maintained by ADR-002: drift is fixed by reconciling mirrors against
  contract tests, never by codegen or unification.
- Staleness policy: 60s ISR TTL is deliberate (F8, 2026-08-25). On-demand revalidation is a
  decision item (D1), not a scheduled task.
- phpstan baseline is 349 findings; bar is "no new findings", not burn-down.
- Heartbeat-style env-gated features are no-op until the operator sets vars; unset = rollback.

## Tasks

### T1 — Integration sync failure observability (finding 3; highest value per line)

Files:
- `backend/app/Services/Integrations/RssSyncService.php` (catch at :99-100 returns null silently)
- `backend/app/Services/Integrations/YoutubeSyncService.php` (catch at :98-99 returns null silently)
- `backend/app/Services/Integrations/SippSyncService.php` (catches at :109, :229, :267-273 build
  `failure_message` payloads but never log; :201 aggregates per-date failures)
- `backend/app/Services/SystemHealth/HealthCheckService.php` (degrades markers to null quietly)
- `backend/config/services.php` or a new `config/integrations.php` for the env var
- `backend/.env.example` + `ops/ENVIRONMENT.md`

Changes:
1. Every catch that currently discards or payload-encodes an exception gets a
   `Log::warning('rss sync failed', ['error' => ...])` (or `error` for SIPP fetch failures) —
   message + context, rethrow nothing (existing soft-failure semantics unchanged).
2. Extend the existing `App\Support\Heartbeat` pattern (2026-08-25): one new env var
   `INTEGRATION_SYNC_HEARTBEAT_URL`, pinged once per completed run with `ok = run succeeded`,
   wired where each service (or its calling command, wherever `IntegrationRunCoordinator`
   records the final outcome) settles success/partial/fail. Fail-soft, SafeOutboundUrl-guarded,
   blank = no-op — identical contract to `BACKUP_HEARTBEAT_URL` / `QUEUE_FAIL_HEARTBEAT_URL`.
3. `HealthCheckService`: log at warning when a marker degrades (deploy marker unreadable),
   no heartbeat (health already has its own endpoint monitoring story).

Verification: new Unit tests for the logging/heartbeat behavior using the nullable-ctor
pattern (see execution conventions — services must stay constructible with zero args);
`composer test`, pint, phpstan no-new-findings. Manual: unset var → no behavior change.

Risk/rollback: low. Logging cannot change control flow. Heartbeat is env-gated no-op.
Revert the single commit.

### T2 — Status/maintenance pages: classify fetch failure vs backend error (finding 5 partial)

Files:
- `frontend/src/app/(public)/status/page.tsx:64-75` — `catch → null` and `!res.ok → null` are
  indistinguishable
- `frontend/src/app/maintenance/page.tsx:94` — same shape

Changes: return a discriminated result (e.g. `{ state: 'ok', data } | { state: 'unreachable' } |
{ state: 'error', status }`) and render distinct copy for unreachable vs errored so ops can
tell "cPanel/network down" from "backend up but failing". These two pages intentionally fetch
direct-to-origin with their own token header (outside the three CMS clients) — keep that, only
fix the conflation. Do NOT route them through the signed client.

Verification: vitest for the classifier; `bun run lint`, `typecheck`, `test`; eyeball both
pages in dev with backend stopped vs returning 500.

Risk/rollback: low, page-local. Revert commit.

### T3 — One spelling for the admin_it check (finding 4)

Files: `backend/app/Http/Controllers/Api/V1/Admin/UserController.php:96,125` — raw
`$user->role === 'admin_it'` → `$user->isAdminIt()` (model method at `app/Models/User.php:95`).
Guard-the-last-admin semantics identical; behavior covered by existing Feature tests
(`UserControllerTest` last-admin-demote cases — confirm they exist; if not, add one).

Verification: `composer test --filter=UserController`, pint, phpstan.

Risk/rollback: trivial. Revert commit.

### T4 — Reconcile `ApiPost` / `AdminPost` drift (finding 5; ADR-002-compliant)

Files:
- `frontend/src/lib/cms-types.ts` (`ApiPost`)
- `frontend/src/lib/cms-admin-types.ts:218` (`AdminPost`)
- Reference: backend Post resource/controllers + contract tests in
  `backend/tests/Feature/Api/V1/Contract/`

Changes: verify each drifted field against the actual backend wire shape
(`author_id` nullability, `deleted_at` presence, `status` union, admin-only fields), then
correct whichever mirror is wrong. If a contract test fails during verification, the API
changed — per ADR-002 update BOTH sides and note it in the commit message. No unification,
no codegen.

Verification: `bun run typecheck` + full vitest; backend contract suite green.

Risk/rollback: type-only unless a contract test exposes a real API/backend mismatch (then that
mismatch is the finding, handle in-commit). Revert commit.

### T5 — ADR-004 stub: resolve ADR-003's dangling reference (finding 7)

Files: `docs/adr-004-nonce-csp.md` (new), link from `docs/INDEX.md`.

Content: status **Proposed (parked)** — nonce-based CSP for app-router inline scripts.
Records: the ADR-003 re-open triggers (stored-XSS finding, or Next.js first-class nonce
support), the 2026-09-05 recommendation against doing it now, and the prerequisite inventory
(ejecting/fencing Next inline bootstrap scripts on cPanel). No implementation scheduled.

Verification: markdown only; INDEX updated; no code.

Risk/rollback: none.

### T6 — release.yml: guard untagged dispatch publishes (finding 7, downgraded)

Files: `.github/workflows/release.yml` (dispatch block :7-20, publish gating :468-469).

Changes: add boolean input `allow_untagged_publish` default `false`; when
`workflow_dispatch && !inputs.draft && !inputs.allow_untagged_publish`, fail the publish job
early with a clear message (tag-push path unaffected). Preserves the draft-by-default dispatch
test vehicle.

Verification: `actionlint` (if available locally; else YAML parse + careful diff — CI-resilience
plan precedent f1e9c94). No release cut to test it; note in commit message that first exercise
is the next dispatch.

Risk/rollback: CI-only, guarded path is dispatch-only. Revert commit.

### T7 — Stretch: route/middleware authorization matrix test (hardens finding 4)

Files: `backend/tests/Feature/Api/V1/MiddlewareMatrixTest.php` (new).

Content: pin every route in `routes/api.php` to its expected middleware tier (anonymous /
signed / auth / admin_staff-allowed / admin_it-only) by asserting against the Route facade.
This is the prerequisite the 2026-08-25 decisions table named before any route regrouping
(20+ per-route `admin.role:admin_it` repetitions), and it makes a forgotten-tier escalation
impossible to merge silently. If time-boxed out, it stays top of the next plan.

Verification: `composer test`; test must pass against current routes unchanged.

Risk/rollback: test-only, no behavior change.

## Decision items (operator; not scheduled)

- **D1 — On-demand revalidation webhook** (finding 2). Signed `POST /api/v1/public/revalidate`
  from Laravel on content writes → `revalidatePath/revalidateTag` in Next. Would dissolve the
  release-prerender fragility that costs the 3-attempt build retry + 7-attempt preflight, and
  supersedes the deliberate 60s staleness (F8) — needs explicit operator sign-off for that
  reason. Medium effort, touches backend public API + frontend; recommend doing it only if
  release flakiness recurs after the retry-loop validation.
- **D2 — The parked 2026-08-25 decisions table** (finding 4 remainder): MediaFileService
  decomposition, FormRequest unification, menu-integrity extraction out of MenuController,
  admin SPA hook consolidation (`usePaginatedList` vs `useAdminResource`). Recommendations
  already recorded in `docs/archive/2026-08-25/`; awaiting operator picks.
- **D3 — Gallery/Menu controller thinning** (finding 4): folds into D2's FormRequest +
  extraction decisions; not separately scheduled.

## Operator-blocked (finding 1; no code tasks)

- The B1 staging drill remains the only path to touching anything inside the updater seal
  (including retiring dead-on-target fragments like `systemctl restart`). Runner-relocation
  (A3) stays blocked on sealed `LayoutMap::runnerPath`. Nothing in this plan edits
  `packages/updater/src/`.

## Verification (whole plan)

Per task above, plus at the end: `cd backend && composer test` (expect ~994 passed / 1
pre-existing skip), `./vendor/bin/pint`, `./vendor/bin/phpstan analyse` (≤ 349 baseline);
`cd frontend && bun run lint && bun run typecheck && bun run test`; `actionlint` if T6 lands.
Docs-only tasks (T5) need no suite run. CI green on pushed master before calling done.

## Rollback

Every task is one small commit; revert individually. T1's heartbeat is additionally
env-gated (unset var = feature off in prod without any revert).

## Out of scope — do not do

- Any edit under `packages/updater/src/` (ADR-001 seal, ratchet 12,955).
- API codegen or client unification (ADR-002; three-client unification parked).
- Nonce CSP implementation (ADR-003; T5 writes the parked ADR-004 stub only).
- WordPress importer changes (rejected twice), Filament changes (ops-console declaration),
  homepage layout anything (operator rejected), phpstan baseline burn-down, transport-level
  release retries beyond what f1e9c94 shipped.
