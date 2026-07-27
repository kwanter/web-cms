# Security Assessment Plan — Staging Site

**Date drafted:** 2026-07-27
**Primary target:** `https://test.pn-tanahgrogot.go.id` (cPanel subdomain, Next.js 16 Node app)
**Coupled target:** `https://api.pn-tanahgrogot.go.id` (Laravel 12 backend, **shared with production**)
**Plan type:** Assessment plan (scoping + methodology). Not the assessment itself.
**Prior audits:** `.planning/security-audit-2026-05-19.md`, `.planning/security-audit-2026-06-01.md` (production-readiness, SEC-001→SEC-018 + NEW-001/002). This plan complements, not replaces, them.

---

## 1. Objective

Produce an evidence-based security assessment of the **staging** surface, with staging-specific risk emphasis. Staging here is non-trivial: the staging **frontend** talks to the **production backend and database**. A staging frontend compromise is therefore a production data compromise. The assessment must prove this boundary is enforced, or surface where it is not.

### Success criteria
- Every in-scope target enumerated with a tested control or a documented finding.
- Each finding carries: severity, OWASP class, evidence (request/response or file:line), repro, and recommended fix.
- A staging→production escalation path analysis is included for every finding on the staging frontend.
- Re-test confirms all P1/P2 remediated; P3 tracked.

---

## 2. Scope

### In scope
| Surface | Location |
|---|---|
| Staging frontend (public) | `https://test.pn-tanahgrogot.go.id/*` |
| Staging frontend host env | `/home/CPANEL_USER/public_html/test.pn-tanahgrogot.go.id` (`.env`, `.next/standalone`, `server.js`) |
| cPanel Node app config | App root, startup file, env vars set via SetEnv/.htaccess |
| Public CMS API (shared) | `https://api.pn-tanahgrogot.go.id/api/v1/public/*` |
| Admin surface (shared) | `https://api.pn-tanahgrogot.go.id/admin/*` (Filament) |
| Auth/session boundary | Sanctum cookies, CSRF, `SANCTUM_STATEFUL_DOMAINS` |
| Signed-read protocol | build-v1 + legacy runtime HMAC (`ValidateApiSignature.php`) |
| Updater V2 | `/storage/app/updates/staging` extraction path, release-package verification |

### Out of scope (this run)
- Production-only deploy hardening (covered 2026-06-01).
- Network/OS hardening below cPanel (host provider responsibility; flag only if observable).
- Source code review of dependencies in `vendor/` and `node_modules/` (defer to `composer audit` / Dependabot).
- DoS load-testing (no volume traffic against a shared-prod backend).

### Explicit non-goal
Do **not** run destructive probes, fuzzers that write data, or brute-force that locks accounts against the shared backend. Read-only and single-shot auth attempts only.

---

## 3. Target Inventory (recon baseline, captured 2026-07-27)

| Target | Result | Note |
|---|---|---|
| `GET /` staging | 200, LiteSpeed, HTTP/2 | CSP + HSTS preload + XFO + XCTO + Referrer-Policy + Permissions-Policy present |
| `/.env` staging | 404 | Not leaked ✓ |
| `/admin/login` backend | 200 | `x-powered-by: PHP/8.3.30` leaks version (S-INFO-1) |
| `/api/v1/health` | 200 JSON | Returns `server_time` in Asia/Makassar (S-INFO-2) |
| Session cookie scope | `domain=.pn-tanahgrogot.go.id` | Parent-domain cookie spans test+api+root (S-AUTH-1 candidate) |
| `XSRF-TOKEN` cookie | httponly absent (intentional) | JS-readable for `X-XSRF-TOKEN` header; verify SameSite=Lax holds |
| CSP `script-src` | `'unsafe-inline'` | Next.js requirement; assess mitigations (nonce/hash) |
| CSP `connect-src` | includes `localhost:8000`, `127.0.0.1:8000` | Leftover dev entries (S-CFG-1) |

---

## 4. Prerequisites & Access Required

To execute the remaining live checks, the auditor requires:
1. **Presence-only staging credential status:** cPanel/SSH operator output or cPanel UI confirmation stating only whether `BACKEND_API_SHARED_SECRET` and `BACKEND_API_BUILD_SHARED_SECRET` are present. Never provide values or a raw environment dump. (Pillar A.1/A.2.)
2. **Authenticated test path:** One disposable Filament `admin_it` account, or operator-executed browser results, for session rotation, logout invalidation, CSRF, role, and effective cookie checks (Pillars B and G) without touching real user accounts.

---

## 5. Methodology — by risk pillar

### Pillar A — Staging→Production Escalation (highest priority)
Staging frontend shares prod backend. Prove the boundary.

1. **Secret isolation (Runtime).** Operator asserts staging lacks `BACKEND_API_SHARED_SECRET` (runtime). Host-verify on day 1. *Fork:* If absent, how does staging sign public API reads? (Unsigned path? Stale ISR pages? Secret under different name?) Document the exposure. If present, document the blast radius: can the secret be exfiltrated (via RCE or file-read) to forge signed reads against prod?
2. **Build-v1 separation.** Staging frontend must NOT carry `BACKEND_API_BUILD_SHARED_SECRET` (build-only). Verify build credential absent. Record all API credential sources; runtime credential presence follows A.1 host result.
3. **DB adjacency.** Confirm staging has no direct DB handle; it only sees the public API. Any path from staging frontend to a non-public endpoint is a finding.
4. **Admin reachability from staging origin.** Can a staging-sourced request reach `/admin/*` or non-public `/api/v1/*`? Test CORS preflight + credentialed request from `test.` origin to `api.` host.

### Pillar B — Auth & Session (Sanctum / cookie domain)
1. **Cookie domain sprawl.** `domain=.pn-tanahgrogot.go.id` means any subdomain defect can touch the session. Sibling subdomains are confirmed closed (none exist). Residual risk: XSS or cookie overwrite among the three known origins (`test.`, `api.`, root). Assess session-fixation / cookie-injection vectors across these three.
2. **CSRF.** Re-verify the historical CSRF fix (see `Inbox/cms-csrf-debugging.md`). Confirm: `/sanctum/csrf-cookie` sets cookie on path `/`, `X-XSRF-TOKEN` echoed, 419 does not occur on valid login, and state-changing endpoints reject missing/mismatched token.
3. **SameSite=Lax boundary.** Confirm cross-site state changes (POST from a third-party origin) are blocked; document any top-level GET that mutates state.
4. **Session expiry / rotation.** Check `SANCTUM_EXPIRATION=20160` (14d) is appropriate; check rotation on privilege change (login, role change).
5. **Logout invalidation.** Confirm server-side session invalidation, not just cookie clear.

### Pillar C — Signed-read protocol (HMAC)
1. **Replay window.** build-v1: -120s/+30s; legacy runtime: ±300s. Confirm enforced; attempt replay outside window.
2. **Legacy runtime fallback.** Any request without `X-API-Key-Id` falls to legacy ±300s path. Confirm legacy cannot bypass build-v1-only protections and that there is no auth-bypass via key-id confusion (covered by `ValidateApiSignatureBuildV1Test.php` — re-verify green).
3. **Body/query integrity.** build-v1 integrity-binds canonical query; legacy does not. Confirm query tampering on legacy is detected where the endpoint is sensitive.
4. **Secret strength + distinctness.** `ApiCredentials::validate()` requires 64-hex and `runtime != build`. Re-run `php artisan api:validate-credentials --require-build`.

### Pillar D — Input validation & injection
1. **SQLi.** All Eloquent + query-builder usage; spot-check raw `whereRaw`/`DB::statement` (grep for `raw`, `selectRaw`, parameterized vs interpolated).
2. **Command injection.** Re-verify NEW-001 fix (`BackupManager.php` whitelist). Grep `Process::fromShellCommandline`, `shell_exec`, `exec`, `system`, backticks — target = `Updater/` subsystem.
3. **SSRF.** `AdminRssController::sync`, `BackendProbe`, preview/signature flows fetch URLs. Confirm allowlist or signed-URL constraint.
4. **Path traversal.** Updater extraction (`storage/app/updates/staging`), file download controller (the MONJA/legacy path serving — see `simon-monja-filecontroller-test-path` skill pattern if ported), media disk reads.
5. **XSS.** Stored XSS via CMS content (HTML purifier `mews/purifier` config), file-grid alt text, attachment filenames, preview rendering. Confirm purifier config matches `config/purifier.php` safe set.
6. **Mass assignment.** Filament forms + Eloquent `fillable`/`guarded`.

### Pillar E — Headers & transport
1. **CSP hardening.** Remove `localhost:8000`/`127.0.0.1:8000` from prod `connect-src` (S-CFG-1). Assess nonce/hash feasibility to retire `unsafe-inline` in `script-src` (Next.js supports).
2. **Info disclosure.** Suppress `x-powered-by: PHP/8.3.30` (S-INFO-1) via `expose_php=Off` or middleware. Remove `server_time` from `/health` public response or gate behind auth (S-INFO-2).
3. **TLS.** Validate cert chain, HSTS preload enrollment (already set, confirm submission), no TLS1.0/1.1, mixed content scan.
4. **Cookies.** `Secure`, `HttpOnly`, `SameSite` on every cookie; confirm `XSRF-TOKEN` non-HttpOnly is intentional and documented.

### Pillar F — Updater V2 (release-package trust)
1. **Signature verification.** SHA256 of downloaded release package before extraction.
2. **Extraction safety.** `ZipArchive`/tar extraction cannot write outside `storage/app/updates/staging` (zip-slip).
3. **Staging path isolation.** Confirm extracted files cannot reach prod app paths before explicit copy step.
4. **Backup command** stays whitelisted (re-verify NEW-001).

### Pillar G — Rate limit & abuse
1. **Login throttle.** Filament login rate limiter; confirm lockout + no username enumeration in error text.
2. **Public API throttle.** Signed reads against `/api/v1/public/*`; confirm per-IP and per-key limits.
3. **Password reset.** Token expiry, single-use, no enumeration.

### Pillar H — Dependency & config drift
1. `composer audit --locked` (green as of 2026-07-27 after guzzle bump).
2. `npm`/`bun` audit — Dependabot currently flags axios/shell-quote/dompurify/fast-uri/js-yaml/postcss/sharp in `backend/package-lock.json` and `frontend`. Triage each (most are dev-only; document).
3. `.env.production` template has `API_BUILD_SHARED_SECRET=` empty (line 119) — confirm the **deployed** server has it set (verified 2026-07-27 via signed build-v1 GET → 200) but the template drift is a deploy-footgun finding (S-CFG-2).
4. Stray repo artifacts: `backend/public/hot 2` (17-byte file) — confirm not deployed / not Vite dev-mode marker leaking.

---

## 6. Severity Rubric

| Severity | Definition | Staging escalation multiplier |
|---|---|---|
| P1 Critical | RCE, auth bypass, prod-data write from staging | Escalate ONLY if finding grants *new* prod access (e.g. secret exfil, admin cookie theft). Shared-backend adjacency alone is a context note, not auto-P1. |
| P2 High | SSRF, SQLi, signed-secret leak path, CSRF on state change | +1 if exploitable from staging origin and grants new prod access |
| P3 Medium | Info disclosure, missing hardening, weak header | Cap at P3 unless chained |
| P4 Low | Hygiene, doc gap, dev-only dep advisory | Track, no block |

---

## 7. Tools

- `curl` (manual headers, signed-request replay)
- Node one-liner for HMAC signing (build-v1 + legacy) — same pattern used in recon
- `composer audit --locked`, `bun audit` / `npm audit`
- Browser DevTools (cookie scope, CSP violations, Network tab)
- `grep`/`ast_grep` for sink patterns (raw SQL, shell, file path concat)
- `php artisan api:validate-credentials --require-build`
- LSP `references` for any auth/middleware change
- No active exploit frameworks (out of policy for shared-prod target)

---

## 8. Sequence (single assessor, ~1 day)

1. **Recon freeze** — capture current headers/cookies for both targets (done 2026-07-27, re-confirm on assessment day).
2. **Pillar A** first — staging→prod boundary is the differentiating risk.
3. **Pillar C** (HMAC) + **Pillar B** (auth) — auth spine.
4. **Pillar D** (input/injection) — code-led, grep-driven.
5. **Pillar F** (updater) + **Pillar E** (headers/transport).
6. **Pillar G** (rate limit) + **Pillar H** (deps/config drift).
7. **Write-up** — one finding per row, evidence-anchored.
8. **Re-test** — P1/P2 fixes confirmed closed.

---

## 9. Deliverables

1. `docs/audit-2026-07-27-staging/findings.md` — finding table (ID, severity, OWASP, evidence, repro, fix, status).
2. `docs/audit-2026-07-27-staging/escalation-map.md` — staging→prod blast-radius diagram per finding.
3. `docs/audit-2026-07-27-staging/raw-evidence/` — curl transcripts, signed-request outputs (redact secrets).
4. Summary scorecard + sign-off (mirrors 2026-06-01 format).

---

## 10. Risks & Assumptions

- **Assumption:** staging frontend and prod frontend differ only in subdomain + `NEXT_PUBLIC_*` env. If they diverge in code, re-scope.
- **Assumption:** `test.pn-tanahgrogot.go.id` is the only staging origin. Confirm no `staging.`, `dev.`, preview branches deployed.
- **Risk:** shared backend means findings on `api.` are **not** staging-isolated; a backend finding is implicitly a prod finding and must be flagged as such.
- **Risk:** HSTS preload on staging means rollback of the subdomain is slow (months). Any "remove staging" decision must account for preload removal.
- **Blocker condition:** if at any point a probe would mutate prod data or lock an account, STOP and request explicit approval before continuing.

---

## 11. Acceptance Gate

Assessment is complete when:
- All 8 pillars have at least one tested control or a documented finding.
- Every P1/P2 has a re-test confirming remediation (or an accepted-risk sign-off).
- Escalation-map names the worst-case staging→prod path explicitly.
- No destructive probe was run against the shared backend (attested in raw-evidence).

---

## Known Facts & Pending Verification

1. **Separate staging DB?** No. `test.` is a second frontend against the shared production backend/database.
2. **Sibling subdomains?** None beyond `test.`, `api.`, and the root origin.
3. **Runtime secret?** Operator states `BACKEND_API_SHARED_SECRET` is absent; presence-only host verification remains pending.
4. **Build secret?** `BACKEND_API_BUILD_SHARED_SECRET` is unconfirmed and should be absent from the deployed Node runtime; presence-only host verification remains pending.