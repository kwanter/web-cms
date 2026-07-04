# Design Spec — web-cms Full Intensive Audit (2026-07-03)

**Date:** 2026-07-03
**Audit type:** Full intensive, multi-lens, full-repo sweep
**Predecessor:** 2026-06-23 cPanel production-readiness audit (shipped clean at v1.2.0; this audit is broader scope)
**Execution model:** Approach C (area-siloed, dual-tagged findings), report-only (no fixes)
**Pass bar:** Every finding verified with evidence (test/scan/lint output or code citation). Zero unresolved Critical/High findings to declare "clean." Known issues explicitly deferred with rationale.

---

## 1. Problem Statement

The 2026-06-23 audit was narrowly scoped to **cPanel production-readiness** — one deploy lens. It explicitly deferred five concerns:

1. N+1 query optimization (March scan HIGH-004)
2. WCAG accessibility audit
3. The `cms-client.ts` server-only boundary (CP-F02-1, latent secret-leak risk)
4. InsForge backend migration (verified inert, not used)
5. VPS deployment paths (`ops/apache`, `ops/systemd`, `ops/supervisor`)

No comprehensive audit exists against the **security, architecture, ops-reliability, and frontend-correctness** lenses simultaneously. This audit closes that gap.

## 2. Scope

### In scope
- **Backend:** `backend/app/`, `backend/routes/`, `backend/config/`, `backend/database/migrations/`, `backend/tests/`
- **Frontend:** `frontend/src/`, `frontend/scripts/`, `frontend/next.config.*`, `frontend/package.json`
- **Ops & pipeline:** `ops/`, `.github/workflows/`, `ops/scripts/`, the in-app updater (`backend/app/Services/Updater/`, `backend/app/Services/Scan/`)
- **Docs reconciliation:** `prd.md`, `AGENTS.md`, `CHANGELOG.md`, `VERSION`, `ops/*.md`, prior audit docs

### Out of scope (will be logged, not investigated)
- Performance benchmarking beyond N+1 detection (no load tests)
- Visual / brand design review
- Localization (i18n) completeness
- Anything in `node_modules/`, `vendor/`, `.next/`, build artifacts, IDE configs

## 3. Lenses (applied to every area)

Every file/feature examined is checked against all four lenses:

| Lens | What it asks |
|------|--------------|
| **Security & Auth** | OWASP-style: auth/session, authz on every mutation, file-upload abuse, SQLi, secrets, rate limits, CSRF, dependency CVEs |
| **Code Quality & Architecture** | Layering (controller/service/model), dead code, N+1, error handling consistency, API contract drift (Laravel ↔ TS types) |
| **Production/Ops Reliability** | Data loss, backup integrity, migration safety, queue/job failure handling, monitoring gaps, deploy runbook accuracy |
| **Frontend & UX Correctness** | Next 16 / React 19 edge cases, hydration, server-only boundaries, accessibility (WCAG), bundle, runtime errors |

## 4. Execution Structure — Approach C (Hybrid, dual-tagged)

Walk each area **once**, applying all four lenses via a per-area checklist. Every finding is tagged:

```
{ID, Area, Lens, Severity, Title, Evidence, Status}
```

The REPORT.md findings table can be sliced by area (rows) or by lens (column groups).

### Why not Approach A or B
- **A (area-sequential strict):** fragments cross-cutting concerns (e.g., the cms-client secret issue touches backend auth + frontend).
- **B (lens-sequential):** walks the same files four times; slow and findings collide.

## 5. Phases

### Phase 0 — Reconnaissance (baselines)
Capture current state before any audit conclusions.

- **Backend baselines:** `composer test`, `php artisan test`, `./vendor/bin/pint --test`, PHPStan (or Larastan) baseline
- **Frontend baselines:** `bun run test`, `bun run lint`, `bun run typecheck`, `bun run build`
- **Dependency audit:** `composer audit`, `bun audit` (or `bun pm ls` + manual CVE check if `bun audit` unavailable)
- **Built-in scan services:** execute `SecurityAuditService`, `DependencyAuditService`, `DatabaseHealthService`, `ConfigurationValidator` via artisan and capture stdout
- **Secrets sweep:** targeted grep for hardcoded credentials, `password =`, `secret =`, API keys, leaked `.env` values
- **Reconcile** against `docs/scan/REPORT.md`, `docs/IMPROVEMENT-PLAN-EXECUTION-REPORT.md`, and 2026-06-23 closeout

**Output:** `docs/audit-2026-07-03/00-reconnaissance.md` — baselines, tool availability, anything already red.

### Phase 1 — Backend area
Walk `backend/app/`. Apply 4-lens checklist. Focus surfaces:

- **Auth/Authz:** every route in `routes/api.php` (199 lines). Confirm Sanctum guard on `/admin/*`, public-only on `/public/*`. Policy/gate coverage for owner-scoped mutations (posts, media, applications, surveys).
- **Security:** `MediaFileController` upload chain, `Scan/SecurityAuditService` findings, mass-assignment (`$fillable`), SQLi (`DB::raw` / `whereRaw` with user input), CSRF on web routes, the `Updater` services (host allowlist, manifest strictness — verify still hard post-2026-06-23).
- **Architecture:** controller/service/model layering, fat controllers, deferred N+1 risks (March HIGH-004), observers, job failure handling in `app/Jobs`.
- **Ops reliability:** migrations (47 — destructive ops? dropped columns without fallback?), scheduled jobs, backup integrity, audit-log coverage gaps.

**Output:** `docs/audit-2026-07-03/01-backend-summary.md`

### Phase 2 — Frontend area
Walk `frontend/src/`. Apply 4-lens checklist. Focus surfaces:

- **Security:** the **deferred `cms-client.ts` server-only boundary** (CP-F02-1) — re-verify status, examine the 3 widgets (`jadwal-sidang-widget`, `rss-sidebar-widget`, `rss-widget`), document the API-route refactor recommendation. Token storage (localStorage vs httpOnly cookie?). XSS surfaces (`dangerouslySetInnerHTML` in post render?).
- **Architecture:** CMS client pattern, mapper consistency (`lib/mappers` ↔ backend resources ↔ `types/`), dead code (any more `@honcho`-style leftovers?), error boundary coverage.
- **Frontend correctness:** hydration mismatches, broken server-only widgets at runtime, Suspense/streaming edge cases, React 19 / Next 16 upgrade debt, `metadata` API correctness, image optimization.
- **Accessibility (WCAG):** focus management, semantic HTML, alt text on gallery, keyboard nav in CMS dashboard, color contrast in shadcn theme.

**Output:** `docs/audit-2026-07-03/02-frontend-summary.md`

### Phase 3 — Ops & pipeline
- **Pipeline:** `.github/workflows/release.yml` (forbidden-file scan, test gate, required-paths — verify still enforced), `ops/scripts/cpanel-package.sh`, updater chain (`ArtifactDownloader` / `ReleaseInstaller` / `BackupManager` — shell-injection allowlist complete?).
- **Ops docs:** `DEPLOYMENT.md` ↔ `CPANEL_DEPLOYMENT.md` consistency (reconfirm CP-O03), env template coverage, cron + queue fallback, `cpanel-preflight.sh` correctness.
- **Secrets in ops:** scan scripts for hardcoded paths/credentials, `cpanel.env.template` vs `.env` drift.
- **Backup/restore:** `BACKUP-RESTORE.md` accuracy vs `BackupManager` code.

**Output:** `docs/audit-2026-07-03/03-ops-summary.md`

### Phase 4 — Cross-cutting synthesis
- **Data-flow integrity:** upload → storage → public serve end-to-end (the `PUBLIC_DISK_ROOT` chain).
- **Auth boundary end-to-end:** Sanctum token issue → middleware → policy → response shape.
- **InsForge SDK:** reconfirm still inert (no actual SDK calls in app code).
- **Doc drift:** PRD vs actual feature set, `AGENTS.md` accuracy, `CHANGELOG.md` vs `VERSION`.

**Output:** `docs/audit-2026-07-03/04-cross-cutting.md`

### Phase 5 — REPORT.md + closeout
- Consolidate all findings into the **findings index table** (`ID | Area | Lens | Severity | Title | Status`).
- **Severity rubric:**
  - **Critical:** data loss / RCE / auth bypass / secret leak
  - **High:** privilege escalation / info leak / unvalidated public mutation
  - **Medium:** logic bug / hardening gap / missing rate limit
  - **Low:** polish / latent risk / doc drift
- Each finding: evidence, repro/verification command, recommended fix.
- Executive summary, deferred items section, delta-vs-2026-06-23 section.

**Output:** `docs/audit-2026-07-03/REPORT.md`

## 6. Findings ID Convention

`FA-<area>-<NN>` where `<area>` ∈ `{B,E,O,P,X,C}` for Backend / Frontend / Ops / Pipeline / cross-cutting / Config.

Examples: `FA-B01` (backend finding #1), `FA-E03` (frontend #3), `FA-X02` (cross-cutting #2).

## 7. Verification Standards

A finding is **verified** if at least one of:
1. Reproducible test case (existing or new) fails/pass demonstrating the issue
2. Scan/lint output explicitly flags it (Pint, PHPStan, ESLint, tsc, `composer audit`, `bun audit`, the built-in Scan services)
3. Code citation with file:line and explanation of the failure mode

**Every** finding must carry verification evidence — Critical/High require option 1 or 2 (reproducible or tool-flagged); Medium/Low may use option 3 (code citation) but still need a concrete failure-mode explanation. Findings that cannot meet any option are marked **UNVERIFIED** and excluded from the pass-bar count, with a stated reason (e.g., "needs running production DB").

## 8. Tooling Routing (per global AGENTS.md)

| Task | Tool |
|------|------|
| Symbol definitions, usages, references | MCP `serena` (`find_symbol`, `get_symbol_usages`) |
| Plain text/regex (hardcoded secrets, `DB::raw`, `dangerouslySetInnerHTML`) | Built-in `Grep` first |
| Semantic search ("similar pattern to X") | MCP `qdrant-code` |
| Dependency CVEs | `composer audit` / `bun audit` |
| Test/lint verification | Direct shell |
| Escalation chain | Grep → qdrant-code → serena |

## 9. Deliverables

```
docs/audit-2026-07-03/
├── 00-reconnaissance.md     # baselines, tool output
├── 01-backend-summary.md    # backend findings + verifications
├── 02-frontend-summary.md   # frontend findings + verifications
├── 03-ops-summary.md        # ops + pipeline findings
├── 04-cross-cutting.md      # end-to-end + doc drift
└── REPORT.md                # consolidated findings index + executive summary
```

## 10. Estimate

- **Findings:** 30-50 across all areas
- **Phases:** 6 (0-5)
- **Turns:** 10-16 after plan approval
- **No code changes** (report-only); follow-up PRs are a separate decision after REPORT.md review

## 11. Success Criteria

1. Every area has a summary file with verified findings (or "verified clean" with evidence).
2. REPORT.md findings table is complete and slices cleanly by area and by lens.
3. Every Critical/High finding has a reproducible verification and a concrete fix recommendation.
4. Delta-vs-2026-06-23 section explicitly states what's new, what's resolved, what's still deferred.
5. No placeholders, no contradictions, no ambiguous severities.

## 12. Risks & Mitigations

| Risk | Mitigation |
|------|------------|
| Scope creep into fixes | Strict report-only policy; fixes are a follow-up decision |
| False positives from manual review | Require verification (test/scan/lint) for every High+ finding |
| Tooling unavailable (e.g., MCP server down) | Fall back to built-in tools silently per global AGENTS.md |
| Cross-cutting findings get lost | Phase 4 dedicated to synthesis; dual-tagging preserves them |
| Findings format drift across summary files | Strict template enforced (see Phase 5) |
