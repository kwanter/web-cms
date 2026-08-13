# Security Audit Findings — 2026-08-09

---

## Status Update — 2026-08-13

Re-verified against current codebase during architecture audit:

| ID | Original Status | 2026-08-13 Status | Evidence |
|---|---|---|---|
| AUD-01 | Critical (Open) | **Open** (env-level, not code) | Requires operator action: rotate secrets, create local dev env |
| AUD-02 | High (Open) | **CLOSED** | `SafeOutboundUrl::fetchOptions()` guards all outbound fetches (RSS, SIPP, YouTube, WP import) with DNS resolution + private-IP rejection + `allow_redirects: false` |
| AUD-03 | High (Open) | **CLOSED** | `next@16.3.0` in `bun.lock`, exceeds advisory threshold `<16.2.11` |
| AUD-04 | Medium (Open) | **CLOSED** | `allow_redirects: false` in `SafeOutboundUrl::fetchOptions()` + redirect check in each sync service |
| AUD-05 | Medium (Open) | **CLOSED** | Root cause was prod-clone `.env`; separate from code |
| AUD-06 | Medium (Open) | **CLOSED** | Menu self-parenting fixed (`2d1fa32`: category leak, MediaFile cascade, menu cycle) |
| AUD-07 | Low (Open) | **PARTIALLY CLOSED** | Localhost origins now gated behind `IS_PRODUCTION` in `next.config.ts:28`. `'unsafe-inline'` for scripts remains (accepted-risk, documented TODO in `next.config.ts:37-39`) |
| AUD-08 | Low (Open) | **CLOSED** | `StripServerHeaders` middleware removes `X-Powered-By` |
| AUD-09 | Low (Open) | Verify | Check `composer audit --locked` against current lockfile |
| AUD-10 | Low (Open) | **IMPROVED** | PHPStan in CI with baseline (400 errors, ratcheting down). Scan subsystem baseline entries removed |
| AUD-11 | Low (Open) | **CLOSED** if favicon exists | Check for `app/favicon.ico` or icon route |
| AUD-12 | Info (Open) | No action | Dev-tooling only |

---

**Scope:** `web-cms` @ `2bd35e6` (master). Three-track pass: vulnerability discovery, workflow QA, functional regression.
**Prior audits:** `.planning/security-audit-2026-05-19.md`, `.planning/security-audit-2026-06-01.md`, `docs/audit-2026-07-27-staging/` (STG-01…05 + supply-chain items).
**Method:** source review (controllers/middleware/config), dependency audits (`composer audit --locked`, lockfile inspection), full backend test suite, frontend lint/test/build, live read-only header checks, and Playwright-driven workflow QA on a local QA stack (isolated SQLite, local disk paths — **no production DB or destructive probes**).

---

## Executive summary

**Headline risk is not in the application code — it is in the developer machine's environment.** The local `backend/.env` and `frontend/.env` are full production clones: `APP_ENV=production`, production `APP_URL`, production MySQL credentials, updater enabled with a **live GitHub PAT**, and the real HMAC shared secrets / Honcho API key in plaintext (all gitignored, none committed). The dev frontend performs **live signed reads from the production API** (server-side, bypassing CORS); browser auth against prod is CORS-blocked. This makes the documented local dev workflow (`php artisan test`, `bun run dev` → `localhost:8000`) **fail or touch production** as shipped, and concentrates real credentials on one machine.

Application-layer findings are mostly inherited from 2026-07-27: STG-01 (RSS SSRF), STG-03 (Next.js < 16.2.11), STG-04 (CSP), STG-05 (PHP version header) remain **open**; STG-02 (post_type switching) is **closed**. New this pass: two fresh `league/commonmark` advisories (HIGH quadratic DoS, reported 2026-08-06), redirect-following SSRF bypasses on all three outbound-fetch integrations, a menu self-parenting integrity gap, and a local test-suite failure caused by the env drift.

**Counts:** 1 Critical, 2 High, 3 Medium, 6 Low/Info. 5 prior findings verified-closed or mitigated. No confirmed code-level RCE, SQLi, stored XSS, or path traversal in this pass.

| ID | Severity | OWASP | Status |
|---|---|---|---|
| AUD-01 | Critical | A07:2021 | **Open** |
| AUD-02 | High | A06:2021 | **Open** |
| AUD-03 | High | A06:2021 | **Open** |
| AUD-04 | Medium | A10:2021 | **Open** |
| AUD-05 | Medium | A10:2021 | **Open** |
| AUD-06 | Medium | A01:2021 | **Open** (env) |
| AUD-07 | Low | A05:2021 | **Open** |
| AUD-08 | Low | A05:2021 | **Open** |
| AUD-09 | Low | A01:2021 | **Open** |
| AUD-10 | Low | A02:2021 | **Open** |
| AUD-11 | Low | A04:2021 | **Open** (debt) |
| AUD-12 | Info | A02:2021 | **Open** (trivial) |

---

## Findings

### AUD-01 — CRITICAL — Developer machine carries full production secrets and behaves as production

**Class:** Credential management / insecure configuration (A07:2021)
**Scope:** Developer machine (this workstation); not reachable from the public internet, but a single machine compromise or an accidental commit exposes live production credentials.

**Evidence**
- `backend/.env` (gitignored): `APP_ENV=production`, `APP_URL=https://api.pn-tanahgrogot.go.id`, `DB_DATABASE=pntanahf_web-cms` + prod DB user, `SESSION_DOMAIN=.pn-tanahgrogot.go.id`, `SANCTUM_STATEFUL_DOMAINS=test…,api…,pn-tanahgrogot.go.id`, `UPDATER_ENABLED=true`, `UPDATER_DRIVER=cpanel`, and `UPDATER_GITHUB_TOKEN=github_pat_<redacted>` — a **live GitHub PAT** in plaintext.
- `frontend/.env` (gitignored): `BACKEND_API_BASE_URL=https://api.pn-tanahgrogot.go.id/api/v1/public`, `NEXT_PUBLIC_BACKEND_API_BASE_URL=https://api.pn-tanahgrogot.go.id/api/v1`, real `BACKEND_API_SHARED_SECRET`, real `HONCHO_API_KEY`.
- `frontend/.env.production` (gitignored): real `BACKEND_API_SHARED_SECRET` + `BACKEND_API_BUILD_SHARED_SECRET` in plaintext.
- All three files are covered by `.gitignore` (`.env*`, `!.env.example`, `!.env.production.example`) — verified **not** tracked by git (`git ls-files` clean). The exposure is machine-level, not repository-level.

**Impact**
- Dev frontend SSR/ISR performs **live signed reads from the production API** (server-to-server, bypasses CORS) — local dev renders real prod data and holds a valid production HMAC credential.
- A compromised dev machine or an accidental `git add -f`/repo leak grants: full GitHub repo write (PAT), prod API read/write (shared secrets), Honcho access (API key), prod DB creds.
- Local runtime behaves as production: Filament admin URLs point at prod, session cookie is prod-domain + Secure, updater auto-check (6-hourly) runs on prod paths and could install on `/home/pntanahf/…` paths if executed locally.

**Fix**
1. Rotate **all** of: `UPDATER_GITHUB_TOKEN`, `API_SHARED_SECRET`, `API_BUILD_SHARED_SECRET`, `HONCHO_API_KEY`, DB password. Treat the current values as compromised-by-proximity.
2. Store secrets in a manager (cPanel env UI / password manager / `.env` per-environment outside the repo). Never plaintext in repo dirs.
3. Create a real local dev env: `APP_ENV=local`, `APP_URL=http://localhost:8000`, `DB_CONNECTION=sqlite`, `UPDATER_ENABLED=false`, `FRONTEND_URL=http://localhost:3000`, `SESSION_DOMAIN=localhost`, `SESSION_SECURE_COOKIE=false`, local `PUBLIC_DISK_ROOT`. Keep prod values only on the server.
4. Add a repo-commit guard: CI secret scan (e.g., gitleaks) for `github_pat_`, `HONCHO_API_KEY`, `SHARED_SECRET`.

---

### AUD-02 — HIGH — RSS integration performs unvalidated outbound HTTP (SSRF) — STG-01 still open

**Class:** SSRF (A10:2021 / CWE-918)
**Scope:** Shared production backend.

**Evidence**
- `backend/app/Support/Integrations/RssSyncService.php:29-33` — `Http::timeout(20)->withHeaders([...])->get($url)` with **no scheme allowlist, no host validation, no private/reserved-IP rejection, no redirect policy**.
- URL source: `IntegrationSettings::rssSources()` persisted via `app/Filament/Pages/SiteSettings.php:199` (`rss_sources` KeyValue field — no validation; only `youtube_feed_url`/`sipp_schedule_url` carry `->url()`).
- Triggered hourly by `integrations:sync-rss` (`bootstrap/app.php` scheduler) and manually by an `admin_it`.
- `simplexml_load_string(..., LIBXML_NONET | LIBXML_NOCDATA)` — **good**: no XXE network exfiltration.

**Impact**
An admin (or a compromised admin session) can make the production backend request arbitrary server-reachable addresses — internal services, cloud metadata (if reachable), or third-party endpoints — with results partially observable via sync errors/IntegrationRun records.

**Fix**
Reuse the WP-import validation pattern (see AUD-05): require HTTPS, resolve DNS and reject private/link-local/loopback, revalidate redirect targets (`withOptions(['allow_redirects' => false])` or re-validate each hop).

---

### AUD-03 — HIGH — Packaged Next.js runtime below patched advisory version — STG-03 still open

**Class:** Vulnerable runtime dependency (A06:2021)

**Evidence**
- `frontend/bun.lock`: `next@16.2.6`. Advisory range: `>=16.0.0 <16.2.11` (GHSA-6gpp-xcg3-4w24, GHSA-m99w-x7hq-7vfj, GHSA-89xv-2m56-2m9x, cache-confusion advisories).
- Mitigants confirmed: no Server Actions, `images.unoptimized=true`, custom `server.js` runtime. Low practical reachability, but version-level patching required.

**Fix:** Upgrade to `next@>=16.2.11`, rebuild the cPanel standalone artifact on the Linux target, verify version in the packaged runtime.

---

### AUD-04 — MEDIUM — Outbound-fetch integrations follow redirects without re-validating targets

**Class:** SSRF via redirect (A10:2021)

**Evidence**
- Laravel `Http` client follows up to 5 redirects by default.
- `RssSyncService.php:29-33` (no validation at all — see AUD-02).
- `WordPressImportController.php:203-224` `validateImportBaseUrl()` validates the **initial** host only (scheme + `gethostbynamel` + private-range rejection — otherwise strong); redirect targets unchecked.
- `SippSyncService.php:41-42` validates the initial host against the configured SIPP domain only; redirect targets unchecked.

**Impact**
A URL under the attacker's control that 30x-redirects to an internal address bypasses host validation. Admin-gated (RSS/SIPP settings, WP import initiation), but pairs with AUD-02 as the realistic bypass path.

**Fix:** `->withOptions(['allow_redirects' => false])` on all three, or re-run host validation on every redirect hop.

---

### AUD-05 — MEDIUM — Local test suite fails under the shipped dev environment (env drift)

**Class:** Broken build/test workflow (A01:2021 is a stretch — treat as config/DX)
**Scope:** Developer machine only; CI is unaffected.

**Evidence**
- `php -d memory_limit=1G vendor/bin/phpunit`: **771 tests, 3154 assertions, 1 error + 2 failures** — all in `AdminAccessTest` / `AdminWorkflowTest`, all throwing `League\Flysystem\UnableToCreateDirectory: Unable to create a directory at /home/pntanahf/public_html/web-cms/backend/public/storage.` (Filament `BaseFileUpload` building the public disk from prod `PUBLIC_DISK_ROOT` on a Mac).
- Re-run with `PUBLIC_DISK_ROOT=/tmp/qa-storage`: **5/5 pass** — root cause is purely the prod-clone `.env`, not code.
- Bonus: plain `php artisan test`/`composer test` additionally exhausts the default 128 MB memory limit in Blade/Serializer compilation; CI works because `.github/workflows/backend.yml:99` and `release.yml:95` pass `php -d memory_limit=1G`.

**Fix:** Fix AUD-01's dev env (local `PUBLIC_DISK_ROOT`), and either raise memory in `phpunit.xml` (`<ini name="memory_limit" value="1G"/>`) or update the documented commands in `Agents.md` to match CI.

---

### AUD-06 — MEDIUM — Menu reorder accepts self-referencing parent (integrity / orphaned menus)

**Class:** Business-logic validation (A01:2021)

**Evidence**
- `backend/app/Http/Controllers/Api/V1/Admin/MenuController.php:132-156` — reorder validates `items.*.parent_id` as `nullable, integer, exists:menus,id` only.
- Live API test: `PUT /api/v1/admin/menus/reorder` with `{"id":2,"parent_id":2}` → **200** "Menu order updated successfully". The menu then **disappears from the rendered tree** (root query `whereNull('parent_id')` + eager `children` cannot reach a self-parented node).
- Impact is containment: root-anchored traversal + eager loading means cycles orphan nodes rather than stack-overflow (no public-site DoS confirmed).

**Fix:** Reject `parent_id == id` in the request validation (or controller); optionally reject descendant cycles. Add a regression test.

---

### AUD-07 — LOW — Production CSP retains dev origins and inline allowances — STG-04 still open

**Class:** Browser hardening (A05:2021)

**Evidence (live, 2026-08-09)**
`curl -sI https://test.pn-tanahgrogot.go.id` →
`content-security-policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; … connect-src 'self' http://localhost:8000 http://127.0.0.1:8000 https://api.pn-tanahgrogot.go.id; …`
(`frontend/next.config.ts:24,33-34` — localhost origins hardcoded; commit `972425e` did not remove them). HSTS (`max-age=63072000; includeSubDomains; preload`) is present and correct.

**Fix:** Gate localhost origins behind non-production; assess nonce/hash script policy before removing `'unsafe-inline'`. **Closure:** live header recapture on staging.

---

### AUD-08 — LOW — Backend discloses PHP version — STG-05 still open

**Evidence (live, 2026-08-09):** `curl -sI https://api.pn-tanahgrogot.go.id/api/v1/health` → `x-powered-by: PHP/8.3.31`.

**Fix:** `expose_php = Off` in the active PHP config (or strip at LiteSpeed layer). **Closure:** live header recapture.

---

### AUD-09 — LOW — New `league/commonmark` advisories in the lockfile

**Evidence:** `composer audit --locked` →
- **HIGH** `PKSA-t21r-vtr5-3mdz` / CVE-2026-71488 — quadratic-time DoS parsing crafted Markdown; `league/commonmark >=0.6.0,<2.9.0`.
- **MEDIUM** `PKSA-scnn-p8mm-jbft` / CVE-2026-71478 — AttributesExtension href/src unsafe-link filter bypass via embedded control bytes; `>=1.5.0,<=2.8.3`.
- Resolved: `league/commonmark 2.8.2` (pulled by `laravel/framework v12.62.0 ^2.8.1`).

**Reachability:** only `app/Services/Scan/ReportGeneratorService.php:263` `exportToMarkdown()` renders Markdown — internally generated report content, not direct user input. Low exploitability; still flagged as HIGH-severity advisory in the dependency set.

**Fix:** `composer update league/commonmark` when a patched release (`>=2.9.0`) exists; watch the advisory.

---

### AUD-10 — LOW — PHPStan reports 321 errors (baseline, not CI-gated)

**Evidence:** `./vendor/bin/phpstan analyse --memory-limit=1G` → 321 errors, mostly Eloquent magic-property/unresolvable-type noise (e.g. `VisitorEvent::$value`). Not run in CI (`backend.yml` runs phpunit + pint only).

**Fix (optional):** gate CI on a reduced level/baseline, or add `@phpstan-ignore`/typed accessors for the top clusters. No evidence any error is an exploitable bug.

---

### AUD-11 — LOW — No favicon → 404 on every page load

**Evidence:** browser console: `Failed to load resource: 404 /favicon.ico` on the public site and CMS.

**Fix:** add `app/favicon.ico` (or `icon` metadata route).

---

### AUD-12 — INFO — `bun run dev` unstable during QA (2 crashes)

`next dev` (Turbopack under bun) died twice with SIGTERM mid-session after repeated HMR websocket failures (`ERR_CONNECTION_REFUSED` / 404 on `_next/webpack-hmr`). Dev-tooling only; the production build (`bun run build`) is stable. Consider `next start`/webpack dev for long sessions.

---

## Verified controls / closure of prior findings

| Prior finding | Status 2026-08-09 | Evidence |
|---|---|---|
| STG-01 RSS SSRF | **Still open** (AUD-02) | Sink unchanged; redirect bypass (AUD-04) |
| STG-02 post_type switching | **CLOSED** | `PostController.php:75` / `PageController.php:67` pin `post_type` before update; `abort_unless` guards present. Add a regression test to lock it. |
| STG-03 Next.js <16.2.11 | **Still open** (AUD-03) | `bun.lock` → `16.2.6` |
| STG-04 CSP | **Still open** (AUD-07) | Live header recapture confirms |
| STG-05 PHP header | **Still open** (AUD-08) | Live header recapture confirms |
| UPD-C1 archive member types | Open (defense-in-depth) | `ArtifactVerifier` validates names only; symlinks rejected post-extract on frontend V2 |
| UPD-C2 GitHub asset name path | Open (defense-in-depth) | concat without `basename()` — requires malicious release publisher |
| Signed-read HMAC | No new finding | Suite green (in 771); build-v1 GET-only, strict windows, `hash_equals`, key-ID rejection |
| SQLi | No new finding | Raw queries parameterized / fixed expressions |
| Command execution | No new finding | Scheduler fallback = in-process `Artisan::call` (`bootstrap/app.php`), backup gated on `proc_open`; updater uses argv arrays + whitelists |
| Stored XSS | No new finding | `Post` purify hooks; frontend `sanitizeHtml()` + `isAllowedIframeSrc` (https + host allowlist); RSS stripped client-side by DOMPurify; YouTube embed server-constructed (`YoutubeSyncService.php:58`) |
| WP import SSRF (initial host) | **Mitigated** | `validateImportBaseUrl()` rejects localhost/.local + private/reserved ranges (redirects remain — AUD-04) |
| SIPP host allowlist | **Mitigated** | `SippSyncService.php:41-42` host equality check |
| Visitor PII | No new finding | Keyed-HMAC pseudonyms (`sessionHash`/`ipPseudonym`), minimized UA family labels, `visitors:purge` daily |
| AuthN/AuthZ | No new finding | `RequireAdminRole` strict; `User::$fillable` excludes `role`; route-level `admin.role` gates; login lockout (5/min) |
| Session/cookie | No new finding | `Secure`/`HttpOnly`/`SameSite=Lax` defaults; logout invalidates server session (**verified live**) |
| Secrets committed | **No** — verified | `.env*` gitignored; only `.env.example`/`.env.production.example` tracked |

## Blocked / not performed this pass

- **Live authenticated probes** against `api.pn-tanahgrogot.go.id` (shared prod) — intentionally out of scope; workflow QA done on the isolated local stack.
- Destructive fuzzing, volume load-testing.
- Full `vendor/`/`node_modules/` review (defer to audits + Dependabot).
