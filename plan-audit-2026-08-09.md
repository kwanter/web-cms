# Plan: Vulnerability Discovery + Workflow QA + Functional Regression (web-cms)

**Drafted:** 2026-08-09
**Branch/HEAD:** `master` @ `2bd35e6`
**Prior audits:** `.planning/security-audit-2026-05-19.md`, `.planning/security-audit-2026-06-01.md`, `docs/plans/security-assessment-staging-2026-07-27.md`. This pass verifies closure of those + covers new ground; does **not** re-raise remediated items as new.

## Objective
Three-track pass over `web-cms`:
1. **Security** — find vulnerabilities introduced or exposed by recent changes, plus a baseline sweep of un-audited surfaces.
2. **Workflow QA** — find user-workflow malfunctions across admin CMS and public site.
3. **Functional regression** — prove the app actually runs (tests green, smoke flows pass) after the latest commits.

**Success** = a single findings table (severity, evidence `file:line`, repro, fix) + a green test/smoke report + a short list of confirmed-broken workflows with fixes proposed. No code is changed in this pass — fixes are proposals pending a separate remediation approval.

## Latest changes in scope (the "latest updates" to verify)
| Commit | Surface | Risk focus |
|---|---|---|
| `cc2dc32` CI preflight strips `/public` suffix | deploy/health | staged deploys failing silently |
| `a05357f` Guzzle bump | deps | `composer audit` regression |
| `518dc07` cPanel 1.4.0 + mobile video carousel | public UI | layout overflow on mobile |
| `cc87260` health ISO `server_time` Asia/Makassar | public/health | info disclosure, CI contract |
| `cd5811f` restore article list markers | public UI | regression of list rendering |
| `77d380b`,`f1c28ce` inspector constrained to rail | admin CMS | inspector truncation / unusable UI |
| `1c1ff1d` drop-cap removed | public UI | none expected |
| `59a971c` webpack for cPanel builds | build/deploy | build-output drift vs dev |
| `972425e` CSP update + remove quick-add card | security/admin | CSP breaking admin inline scripts; menu UX |
| `0cf6b24` menu reorder nested identifiers | admin CMS | nested menu reorder corruption |
| `3e56f2a` closestCorners + drag diagnostics | admin CMS | DnD misordering, console noise |

## Affected Areas
**Backend** (`backend/`)
- `app/Http/Controllers/Api/V1/Public/*` — 16 public endpoints (read-only boundary)
- `app/Http/Controllers/Api/V1/Admin/*` — 19 admin controllers (CRUD, uploads, updater, WP import, settings, RSS, SIPP, visitors)
- `app/Http/Controllers/Api/V1/Auth/*` — Sanctum SPA login/logout/me, NIP-based
- `routes/api.php` — route ordering (`gallery/trash` before `{gallery_item}`), `admin.role` gates
- `app/Filament/Resources/*` — 9 resources (Posts, Pages, GalleryItems, Menus, Applications, Surveys, CaseStatistics, Users, AuditLogs)
- Updater V2: `SystemUpdateController` + release-package extraction (zip-slip class)
- WordPress import: `WordPressImportController` (zip + media fetch)
- Uploads: `UploadController`, `MediaFileController` (path traversal, type sniffing)
- HMAC signed-read middleware (build-v1 + legacy fallback)
- `HealthController`, `StatusController` (info disclosure)

**Frontend** (`frontend/`)
- Next.js 16 + React 19 + TS + Tailwind v4 + shadcn/ui
- CMS admin SPA (auth-gated): posts/pages editor, gallery, menu DnD, inspector rail
- Public site: homepage, article list, post/page detail, video carousel, search
- `lib/cms-admin-client.ts` (Sanctum CSRF + credentials), `lib/cms-client.ts` (signed reads)
- `contexts/auth-context.tsx`

**Infra / deploy**
- cPanel Node app (staging `test.pn-tanahgrogot.go.id`, prod frontend)
- Shared prod backend `api.pn-tanahgrogot.go.id`
- CSP, HSTS, cookie domain `.pn-tanahgrogot.go.id`
- CI preflight health URL

## Steps

### Phase 0 — Orientation (no code changes)
0.1 Graph recon: `code-review-graph get_minimal_context` + `detect_changes` over `HEAD~12..HEAD` to risk-rank the latest commits.
0.2 Diff review: `git log -p HEAD~12..HEAD` over security-sensitive paths (controllers, middleware, CSP config, updater, build config).
0.3 Confirm prior audit status: read `docs/audit-2026-07-27-staging/` findings + which were remediated vs deferred; this pass verifies closure, does not re-discover.

### Phase 1 — Vulnerability discovery (read-only)
Re-scope the 2026-07-27 staging pillars against current HEAD, focused on the latest commits. Each finding → `file:line` evidence + repro + fix proposal; no destructive probes against shared prod backend.

- **A. Auth/Session (Sanctum SPA):** cookie domain sprawl across `test./api./root`, CSRF handshake (`/sanctum/csrf-cookie` → `X-XSRF-TOKEN`), SameSite=Lax, session rotation on login + role change, logout server-side invalidation, `SANCTUM_EXPIRATION` value.
- **B. Authorization:** `admin.role` middleware correctness per route, Filament resource policies, IDOR on admin CRUD via route-model binding (`{gallery_item}`, `{post}`, `{survey}`…), role escalation via `User.$fillable`.
- **C. Signed-read HMAC:** replay window (build-v1 −120/+30s, legacy ±300s), legacy fallback bypass, query/body integrity binding, key-id confusion. Re-run `php artisan api:validate-credentials --require-build`.
- **D. Injection / sinks:** SQLi (`whereRaw`/`selectRaw`/`DB::statement`), command injection (`Process::fromShellCommandline`, `exec`, `shell_exec`, backticks) — focus Updater + WP import, SSRF (`AdminRssController::sync`, `BackendProbe`, WP media fetch), path traversal (Updater extraction, media disk reads, downloads), stored XSS (`mews/purifier` config vs CMS HTML, alt text, attachment filenames, preview rendering), mass-assignment (`$fillable`/`$guarded`, `$request->all()`).
- **E. Files / updater V2:** zip-slip on release-package extraction, staging path isolation, SHA256 verification before extract, backup command whitelist.
- **F. Headers / transport:** CSP (remove `localhost:8000`/`127.0.0.1:8000` from `connect-src`; `unsafe-inline` mitigation), `x-powered-by` leak, `server_time` in `/health`, TLS/HSTS, cookie flags.
- **G. Rate limit / abuse:** Filament login throttle + username enumeration, public API throttle, password-reset token properties.
- **H. Deps / config drift:** `composer audit --locked`, `bun audit`/`npm audit`, `.env.production` template drift (e.g. `API_BUILD_SHARED_SECRET=` empty), stray artifacts (`backend/public/hot`).
- **I. Visitor PII:** `VisitorController` + minimization + purge/rollup commands — court site collects visitor stats; confirm no excessive PII, correct purge.

### Phase 2 — User-workflow malfunction QA
For each flow: walk the code path end-to-end, then drive the running app (Playwright/Chrome DevTools MCP against `php artisan serve` + `bun run dev`) and capture concrete breakage.

**Admin CMS workflows**
- 2.1 Login (NIP + password) → dashboard → logout; wrong-password; deactivated user.
- 2.2 Post/Pages: create draft → inline media upload → preview → publish (incl. scheduled publish) → edit → trash → restore.
- 2.3 Gallery: upload batch → reorder → trash → empty-trash (admin_it only).
- 2.4 Menu DnD reorder: nested identifiers after `0cf6b24` + `3e56f2a` — flat + 2-level + 3-level nesting, persist on refresh. **High-suspicion area.**
- 2.5 Inspector rail (`77d380b`,`f1c28ce`): block inspector usable on small viewport, no horizontal overflow, no content cut off.
- 2.6 System Update: check → install → rollback (dry path only on local; no real fetch).
- 2.7 WordPress Import: analyze → dry-run → import (against fixture, not live).
- 2.8 Settings + Users CRUD (admin_it) + Audit Log read.
- 2.9 Case Statistics sync; SIPP schedule sync; RSS sync.

**Public site workflows**
- 2.10 Homepage loads (SSR/ISR), all sections render, no console errors.
- 2.11 Article list: markers present (`cd5811f`), pagination, category filter, search.
- 2.12 Post/page detail: drop-cap gone (`1c1ff1d`), intro stripped of HTML, media renders.
- 2.13 Mobile video carousel (`518dc07`): no overflow at 320/375/768, swipe works, autoplay behavior.
- 2.14 Menus render from reordered nested data (cross-check with 2.4).
- 2.15 Public applications/surveys submit end-to-end.
- 2.16 Search; RSS feed; Jadwal Sidang; Case Statistics public view.

### Phase 3 — Functional regression (prove it runs)
3.1 Backend: `php artisan test` (full Pest suite). Capture pass/fail/risky counts. Target suites to watch: `PublicApiTest`, `AdminWorkflowTest`, `AdminAccessTest`, `ScheduledPostPublishingTest`, `WordPressImportTest*`, `MediaFileEnhancedApiTest`, `Updater/*`, `Middleware/*`.
3.2 Frontend: `bun run lint && bun run test && bun run build` (build = the webpack cPanel path from `59a971c`).
3.3 Static: `composer audit --locked`, `bun audit`/`npm audit`; `./vendor/bin/pint --test`; Larastan/PHPStan if configured in `backend/phpstan.neon`.
3.4 Smoke: boot both apps, hit `/api/v1/health` (verify ISO `server_time` contract from `cc87260`), `/api/v1/public/posts`, admin login → one CRUD cycle.
3.5 Deploy-preflight check: reproduce the CI preflight health-URL strip logic from `cc2dc32` against a staging-shaped URL to confirm it doesn't 404 on healthy deploys.

### Phase 4 — Report
4.1 `docs/audit-2026-08-09/findings.md` — one table, columns: ID, severity (P1–P4), OWASP class, area, evidence `file:line`, repro, recommended fix, status (open / verified-fixed / accepted-risk). Dedup vs 2026-07-27 set — mark already-closed items as **verified-closed**.
4.2 `docs/audit-2026-08-09/workflow-qa.md` — broken flows with screenshots/steps.
4.3 `docs/audit-2026-08-09/regression.md` — test/build/audit results, smoke outcomes, preflight result.
4.4 One-paragraph executive summary at top of findings.md: headline risk, count by severity, whether latest commits introduced regressions.
4.5 Save Mem0 observation + create `.claude/completions/2026-08-09-security-workflow-audit.md` per project protocol.

## Notes / Constraints
- **Read-only audit first.** No code changes in Phase 1–2. Fixes are *proposals* in the findings table until you approve a remediation phase.
- **No destructive probes** against `api.pn-tanahgrogot.go.id` (shared prod backend). Read-only + single-shot auth attempts only. Local app for workflow QA.
- **Staging = prod backend.** A staging frontend finding is implicitly prod-relevant; flag as such.
- **Prior audit closure** is in scope as *verification*, not re-discovery — don't re-raise remediated items as new.
- Hindsight MCP not available this session; Second Brain recall already loaded via startup hook. Flagged per global CLAUDE.md.
- Tooling preference: `code-review-graph` MCP before grep/Read; Playwright/Chrome DevTools MCP for workflow QA; `context7` for any framework-doc lookups.
- Stale `plan.md` (2026-05-02 mobile-menu plan) left untouched; this plan lives in `plan-audit-2026-08-09.md` to avoid clobbering.

## Out of Scope (this pass)
- Implementing fixes (separate remediation phase after plan approval).
- Volume/DoS load-testing against the shared prod backend.
- Network/OS hardening below cPanel (host-provider responsibility).
- Full source review of `vendor/` and `node_modules/` (defer to `composer audit` / Dependabot).
- Production deploy hardening already covered 2026-06-01 (verify closure only).
- Indexing the codegraph (`.codegraph/` is user-managed).

## Preliminary closure recon (HEAD @ 2bd35e6, pre-approval)
Grounded status of the 5 prior findings, checked against current source — sets the Phase 1 re-verification targets:

| Prior finding | Status now | Evidence |
|---|---|---|
| STG-01 RSS SSRF | **Likely OPEN** | `SiteSettings.php:199` persists `rss_sources` with no scheme/private-IP/redirect policy (only `youtube_feed_url`/`sipp_schedule_url` carry `->url()`). `RssSyncService.php` not at the prior path — Phase 0 must re-locate the outbound-HTTP sink (renamed? moved into `IntegrationSettings`?). |
| STG-02 post_type switching | **CLOSED** | `PostController.php:75` sets `$validated['post_type']='post'`; `PageController.php:67` sets `'page'`, each before update. (`UpdatePostRequest.php:27` still *accepts* the field but the controller pins it — confirm via regression test.) |
| STG-03 Next.js `<16.2.11` | **UNKNOWN → verify** | `package.json` still `"next": "^16.0.0"`. Phase 1 reads `frontend/bun.lock`/`package-lock.json` resolved version + the standalone artifact version. |
| STG-04 CSP localhost + unsafe-inline | **Likely CLOSED (source)** | `next.config.ts` grep for `localhost`/`127.0.0.1`/`unsafe-inline` returned **nothing** — but closure requires a live header recapture from staging. |
| STG-05 `x-powered-by: PHP/8.3.x` | **Code-unverifiable** | Header-level; needs live `curl -I` against staging/backend. |

Net: STG-01 is the live carryover; STG-02 source-closed (confirm with test); STG-03/04/05 each need one targeted verification step. None of this raises a remediated item as new — it confirms or verifies closure.

## Progress
- ✅ Phase 0 — orientation + closure recon (STG-01 open, STG-02 closed, STG-03/04/05 re-verified).
- ✅ Phase 1 — vulnerability discovery: reports in `docs/audit-2026-08-09/findings.md` (AUD-01…12).
- ✅ Phase 3 — regression: `docs/audit-2026-08-09/regression.md` (771 backend + 214 frontend tests, build/lint/pint pass; env-caused failures isolated and proven).
- ✅ Phase 2 — workflow QA: `docs/audit-2026-08-09/workflow-qa.md` (login/posts/menus/logout/mobile overflow green; sticky-toolbar + self-parent notes).
- ✅ Phase 4 — reports written; QA scratch cleaned (qa.sqlite, `.env.local`, servers stopped).
- ⏳ Awaiting user: remediation approval (fixes are proposals; no code changed in this pass).
