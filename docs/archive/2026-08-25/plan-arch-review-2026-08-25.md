# Architecture Review Follow-up Implementation Plan

> **Execution status — 2026-08-25:** Tasks 1-3 executed (commits e600899,
> 9fe77e9, d7627d6, faaf777, ac26627, c7174bb); backend suite 968 passed /
> 1 skipped, frontend lint + typecheck + 388 tests + build:validation green.
> Task 4 closed **no-change**: the component has a live import chain
> (`collections/[id]/page.tsx` → `collection-media-grid.tsx` →
> `collection-media-grid-item.tsx`) — the ponytail dead-list was wrong about
> it. Task 5 executed 2026-08-25 after operator confirmation — Filament panel
> declared ops-console-only in AGENTS.md.
> Operator prerequisites and the decisions table remain open.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Execute the actionable findings from the 2026-08-25 architecture review: off-site backup push + failure observability (F2/F3), the `IntegrationRunCoordinator` consolidation (F4, highest-value remainder), ponytail residue cleanup (F7), and stage the unlock of the V1 updater deletion (F5). Operator-only items (secret rotation F1, drills, decisions) are prerequisites, not code.

**Architecture:** Additive, env-gated code: backups gain an optional remote push + heartbeat; queue failures gain an optional ping; a shared lifecycle class absorbs duplicated code in the three integration sync services. No sealed-subsystem changes (ADR-001); no wire-contract changes (ADR-002); no CSP changes (ADR-003); no new composer/bun dependencies.

**Tech Stack:** Laravel 12, PHPUnit 11, Symfony Process, Laravel HTTP client, existing `SafeOutboundUrl`, Markdown docs.

**Risks & rollback:** All new behavior is gated by env vars that default to unset (deploy = no-op until configured; rollback = unset env + `git revert`). The coordinator refactor is behavior-pinned by existing integration tests — any change in `IntegrationRun` records or invalidation semantics must fail the suite.

---

## Operator prerequisites (NOT code — cannot be done in this plan)

1. **F1 / AUD-01 (Critical, open since 2026-08-09):** rotate `UPDATER_GITHUB_TOKEN`, `API_SHARED_SECRET`, `API_BUILD_SHARED_SECRET`, prod DB password, and retire `HONCHO_API_KEY` (verified 2026-08-25: no in-repo consumer). Rebuild `backend/.env` and `frontend/.env` from `.env.example` with local values (SQLite, `UPDATER_ENABLED=false`, `PUBLIC_DISK_ROOT` local).
2. **Heartbeat service:** create one cron-ping/uptime account (any provider; free tier suffices) and note 3 ping URLs: scheduler, queue-fail, backup. Also add an uptime monitor for `https://api.pn-tanahgrogot.go.id/api/v1/health`.
3. **Off-site backup receiver:** choose a destination reachable over public HTTPS with a dedicated credential (NOT the updater PAT) and decide a passphrase; store the passphrase in the password manager as well — it must survive the loss of the cPanel host.
4. **F5 unlock:** schedule and run the V1-retirement staging drill (appendix in `ops/UPDATE-SYSTEM.md`). A passing drill unlocks a separate V1-deletion plan; do NOT draft it before the drill passes.
5. **Decisions** — see "Decisions needed from operator" at the end; Tasks below do not depend on them except Task 5.

---

### Task 1: Heartbeat helper + off-site backup push (F2 + backup half of F3)

**Files:**
- Create: `backend/app/Support/Heartbeat.php`
- Modify: `backend/app/Console/Commands/BackupDatabase.php`, `backend/config/backup.php`, `backend/.env.example`, `ops/BACKUP-RESTORE.md`
- Create/modify tests: backup command test coverage for push + encryption paths

**New env vars (all optional; unset = current behavior exactly):**
- `BACKUP_REMOTE_PUSH_URL` — receiver endpoint (public HTTPS only)
- `BACKUP_REMOTE_PUSH_TOKEN` — bearer credential for the receiver
- `BACKUP_REMOTE_PASSPHRASE` — when set, dump is encrypted before push
- `BACKUP_HEARTBEAT_URL` — pinged on backup success; `{url}/fail` on failure

- [ ] **Step 1: Read before editing** — `BackupDatabase.php` (note existing `last-run.json` write on success AND failure, off-host `File::copy` fail-soft semantics), `config/backup.php`, existing backup tests, `app/Support/Net/SafeOutboundUrl.php`.

- [ ] **Step 2: `Heartbeat` helper** — `ping(?string $url, bool $ok = true): void`; no-op when URL null; `Http::withOptions(SafeOutboundUrl::fetchOptions($url))` (SSRF guard: http/https only, host validated, private/loopback rejected, redirects blocked — receiver/heartbeat endpoints must be public); appends `/fail` when `!$ok`; never throws — catch all and log a warning. Fail-soft is the contract.

- [ ] **Step 3: Push in `BackupDatabase`** — after the existing local retention and off-host copy:
  1. If `BACKUP_REMOTE_PASSPHRASE` set: encrypt the dump via Symfony Process `openssl enc -aes-256-cbc -pbkdf2 -pass env:BACKUP_REMOTE_PASSPHRASE` (passphrase via env, never argv — mirror the existing `MYSQL_PWD` pattern for mysqldump).
  2. If `BACKUP_REMOTE_PUSH_URL` set: stream the (optionally encrypted) file to the receiver with `Http::withToken(...)->withOptions(SafeOutboundUrl::fetchOptions(...))`, timeout ≥ 120s.
  3. Push/heartbeat failures must NOT fail the backup — log warning, keep existing success semantics (same fail-soft rule as the off-host copy).
  4. Heartbeat ping on the success and failure paths that already write `last-run.json`.

- [ ] **Step 4: Tests** (Http::fake + Storage::fake where the existing tests set the pattern):
  - push fires only when URL configured; not fired when unset
  - passphrase set → artifact is encrypted (decrypt round-trip via the same openssl invocation)
  - receiver 500 → command still exits 0 locally, warning logged, `last-run.json` success preserved
  - `SafeOutboundUrl` rejection path (private-IP receiver) does not abort the backup

- [ ] **Step 5: Docs** — `ops/BACKUP-RESTORE.md`: new "Off-site push" section (env vars, receiver-side retention is the receiver's job, restore = fetch + `openssl enc -d -aes-256-cbc -pbkdf2` + import per existing restore procedures) + a monthly restore-from-offsite drill checklist. `.env.example` gains the four vars with comments.

- [ ] **Step 6: Verify**

Run: `cd backend && php artisan test --filter=Backup && composer test`
Expected: PASS, PASS.

- [ ] **Step 7: Commit**

```bash
git add backend ops/BACKUP-RESTORE.md
git commit -m "feat(backup): optional off-site push with encryption + heartbeat pings"
```

---

### Task 2: Queue-failure hook + cron heartbeat docs (queue/uptime half of F3)

**Files:**
- Modify: `backend/app/Providers/AppServiceProvider.php`, `backend/.env.example`, `ops/DEPLOYMENT.md`

**New env var:** `QUEUE_FAIL_HEARTBEAT_URL` (optional; unset = no-op).

- [ ] **Step 1:** In `AppServiceProvider::boot()`: `Queue::failing(fn (JobFailed $event) => Heartbeat::ping(config('backup.queue_fail_heartbeat_url'), ok: false))` (config key reading the env; reuse Task 1's helper). No throw, no logging of job payload (visitor PII minimization).
- [ ] **Step 2:** Unit test: dispatch a job that throws against `Http::fake`, assert the fail ping fired; unset URL → no request.
- [ ] **Step 3:** `ops/DEPLOYMENT.md` cron section: append heartbeat to both cron lines (scheduler + queue worker) as `... && curl -fsS -m 10 "$SCHEDULER_HEARTBEAT_URL" >/dev/null` style, with a note that the scheduler ping MUST live on the cron command line (a ping scheduled inside `schedule:run` shares the scheduler's failure domain and detects nothing). Add the uptime-monitor line for `/api/v1/health`.
- [ ] **Step 4: Verify** — `cd backend && php artisan test --filter=Heartbeat && composer test` — PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(ops): queue-failure heartbeat + cron liveness ping docs"`

---

### Task 3: IntegrationRunCoordinator — dedupe the three sync services (F4 core)

Behavior-pinned refactor: existing integration tests must pass UNCHANGED. Do not touch `packages/updater` or the WordPress importer.

**Files:**
- Create: `backend/app/Services/Integrations/IntegrationRunCoordinator.php`, `backend/tests/Unit/Integrations/IntegrationRunCoordinatorTest.php`
- Modify: `backend/app/Services/Integrations/RssSyncService.php`, `YoutubeSyncService.php`, `SippSyncService.php`

- [ ] **Step 1: Read and pin current behavior** — the three services + `IntegrationRun` model + existing tests (`IntegrationSyncTest`, SIPP parser tests). Record: exact `IntegrationRun` fields/statuses each service writes today, where each calls `PublicCacheInvalidator`, and SIPP's `sipp-sync` 900s cache lock. These are the invariants.

- [ ] **Step 2: Coordinator** — lifecycle wrapper: begin run (`source`, `running`, `started_at`), execute a `Closure`, mark success/failure with summary counts, always invalidate the public cache on mutation (delegate to `PublicCacheInvalidator`). Add `markPartial()` to the interface even if only SIPP uses it.

- [ ] **Step 3: Migrate RSS first.** Run: `php artisan test --filter=IntegrationSync` — PASS unchanged. Commit `refactor(integrations): route RSS sync through IntegrationRunCoordinator`.
- [ ] **Step 4: Migrate YouTube.** Same gate. Commit per-service.
- [ ] **Step 5: Migrate SIPP** — preserve the cache lock and partial-success semantics exactly. Same gate + `--filter=Sipp` parser tests. Commit.
- [ ] **Step 6: Full suite** — `cd backend && composer test` — PASS. If any wire/test behavior differs, STOP and re-pin before continuing.
- [ ] **Step 7: Close the umbrella remainder explicitly** — `MediaFileService` flatten, FormRequest unification, response-cache middleware, hook fold are NOT in this plan; dispositions recorded in "Decisions" below once the operator confirms.

---

### Task 4: Ponytail residue — `collection-media-grid-item.tsx` (F7)

**Files:**
- Delete (conditional): `frontend/src/components/cms/collection-media-grid-item.tsx`

- [ ] **Step 1:** `grep -rn "collection-media-grid-item" frontend/src --include='*.ts*'` — expect only self-references. If real importers exist, mark this task closed-no-change and note it.
- [ ] **Step 2:** Delete, then `cd frontend && bun run lint && bun run typecheck && bun run test` — all PASS.
- [ ] **Step 3: Commit** — `chore(frontend): remove last ponytail dead component`

---

### Task 5 (only if operator confirms the Filament declaration): docs freeze

**Files:**
- Modify: `AGENTS.md` (Filament paragraph)

- [ ] **Step 1:** Add one sentence to the Filament/panel context: the panel is an ops console (SiteSettings, CutoverControl, auth) — content CRUD stays in the SPA; do not add Filament Resources without an ADR.
- [ ] **Step 2: Commit** — `docs: declare Filament panel ops-console-only scope`

---

### Task 6: Full verification gate

- [ ] **Step 1:** `cd backend && composer test` — PASS.
- [ ] **Step 2:** `cd frontend && bun run lint && bun run typecheck && bun run test && bun run build:validation` — all PASS.
- [ ] **Step 3:** `git status --short` — clean.
- [ ] **Step 4:** Archive: `./ops/scripts/archive-plan.sh plan-arch-review-2026-08-25.md && git commit -m "docs: archive architecture review follow-up plan"`

---

## Decisions needed from operator (recommendations; none block Tasks 1-4)

| Item | Origin | Recommendation |
|---|---|---|
| Batch auth semantics in `MediaFileController` (reject-any vs skip-unauthorized) | umbrella plan Finding 4 | Keep reject-any (fail-closed); document the contract in `docs/api.md` |
| Response-cache middleware for `Public/{Application,CaseStatistic,Survey}Controller` | umbrella plan Finding 5 | Close — CDN `s-maxage=300` covers them; reopen on measured traffic pain |
| FormRequest unification (11 classes vs 29 inline `validate()`) | umbrella plan Finding 6 | Close as won't-do; migrate opportunistically on touch |
| `useAdminResource`/`useAdminCrud` fold | umbrella plan Finding 10 | Close — no drift observed since |
| Filament scope | review F6 / round-11 parked | Declare ops-console-only (Task 5) |
| `HONCHO_API_KEY` retirement | review F1 verification | Retire — no in-repo consumer |

## Skipped deliberately

- **Updater structural changes** — sealed per ADR-001 + LOC ratchet (12,955). The sanctioned ~5k-LOC V1 deletion stays gated on the staging drill (prerequisite 4); it is a separate plan.
- **WordPress importer** — operator excluded twice (2026-08-21).
- **CSP nonce** — ADR-003 re-acceptance stands; re-open trigger unchanged.
- **API codegen** — ADR-002 rejected; spec remains docs/canary only.
- **On-demand ISR revalidation** — deliberate design; revisit only on editor requirement or read-volume growth.
- **Unifying the three API clients** — security boundary, rejected in 2026-08-14 plan.
