# Staging Security Assessment Findings

**Status:** Partial assessment — source review and unauthenticated public checks completed. Host-environment proof and authenticated live checks remain blocked.

**Targets:**
- `https://test.pn-tanahgrogot.go.id` — staging Next.js frontend
- `https://api.pn-tanahgrogot.go.id` — shared production Laravel backend

**Severity rule:** Shared-backend adjacency alone does not increase severity. Severity increases only when a finding grants new production access beyond what the attacker already has.

## Confirmed findings

### STG-01 — Admin-controlled RSS URLs permit server-side outbound requests

- **Severity:** P3 Medium
- **Class:** Server-Side Request Forgery (SSRF) / CWE-918
- **Scope:** Shared production backend, not a staging-frontend bypass
- **Precondition:** Valid, active `admin_it` account

**Evidence**
- `backend/app/Filament/Pages/SiteSettings.php:38-41,195-210,248-277` restricts settings to system administrators but persists arbitrary `rss_sources` values without a URL policy.
- `backend/routes/api.php:160-166` restricts manual RSS synchronization to `admin_it`.
- `backend/app/Support/Integrations/RssSyncService.php:14-32` sends `Http::get($url)` for every configured source without an explicit scheme, hostname, resolved-IP, or redirect-target policy.
- `backend/bootstrap/app.php:35-40` registers `integrations:sync-rss` to run hourly. (The deployed execution of this scheduler is unverified; however, if active, it invokes the synchronization logic autonomously without an active live user session).
An administrator or compromised administrator account can make the production backend request network locations reachable from the server. Without proof of a sensitive reachable target or response exfiltration, this is an admin-controlled outbound request.

**Fix & Closure Criteria**
Validate every outbound URL at save time and immediately before each request. Require HTTPS, maintain an explicit allowlist, resolve DNS and reject private/link-local/loopback addresses, and revalidate redirect targets. **Closure:** Direct, redirected, and private-address requests are explicitly rejected; deployed scheduler behavior verified.

---

### STG-02 — Post and page update endpoints allow content-type switching

- **Severity:** P3 Medium
- **Class:** Integrity / mass-assignment boundary
- **Precondition:** Authenticated administrator authorized to update the record

**Evidence**
- `backend/app/Http/Requests/Api/V1/Admin/UpdatePostRequest.php:22-39` accepts `post_type` values `post` and `page`.
- `backend/app/Http/Controllers/Api/V1/Admin/PostController.php:95-103` verifies the current record is a post, then mass-updates validated fields without restoring `post_type=post`.
- `backend/app/Http/Controllers/Api/V1/Admin/PageController.php:88-99` verifies the current record is a page, then mass-updates validated fields without restoring `post_type=page`.
- Create endpoints correctly force their own types at `PostController.php:72-80` and `PageController.php:64-73`.

An authorized editor can move a record across the post/page boundary, changing which routes and management screens expose it. This violates controller resource invariants and can unexpectedly expose an already-published record on different routes.

**Fix & Closure Criteria**
Remove `post_type` from the shared update request, or force the expected type inside each controller before update. **Closure:** Regression tests added and passing for rejected post-to-page and page-to-post changes.

### STG-03 — Packaged Next.js runtime is below patched advisory version

- **Severity:** P3 Medium (Exploitability dependent on application usage)
- **Class:** Vulnerable runtime dependency

**Evidence**
- `npm audit --omit=dev --json` reports direct `next` advisories affecting `>=16.0.0 <16.2.11`, including `GHSA-6gpp-xcg3-4w24`, `GHSA-m99w-x7hq-7vfj`, `GHSA-89xv-2m56-2m9x`, and cache-confusion advisories.
- Packaged runtime version in the local macOS build is `next@16.2.6` (`frontend/.next/standalone/node_modules/next/package.json`).
- The app uses App Router and a custom production server (`frontend/server.js:27-38`). No Server Actions (`use server`) or configuration-based rewrites (`frontend/next.config.ts`) were found. Image optimization is disabled (`images.unoptimized=true`), reducing relevance of the SVG image-optimizer advisory.
- Current standalone artifact is a local Darwin build. A release should be built for the cPanel Linux target or verified to contain the correct native optional package.

**Impact**
The local release candidate framework is in an affected version range. While not every advisory path is reachable, version-level patching is required because proxy/cache behavior can change as features evolve. (Live production deployment version provenance is unverified).

**Fix & Closure Criteria**
Upgrade Next.js to at least `16.2.11` or the current supported patched release. **Closure:** Target-built standalone inventory confirms updated version; live version provenance confirms deployment.
---

### STG-04 — Production CSP retains development origins and inline-script allowance

- **Severity:** P4 Low
- **Class:** Browser hardening / CSP

**Evidence**
- Live staging response includes `connect-src 'self' http://localhost:8000 http://127.0.0.1:8000 https://api.pn-tanahgrogot.go.id`.
- `frontend/next.config.ts:23-40` always includes both localhost origins and permits `'unsafe-inline'` in `script-src` and `style-src`.
- Strong framing, MIME-sniffing, referrer, permissions, and HSTS headers are otherwise present on the staging frontend.

**Impact**
Localhost allowances broaden destinations available after a browser-side compromise. `'unsafe-inline'` weakens CSP protection against injected script or style content. This requires a separate injection/browser-compromise primitive; none is confirmed.

**Fix & Closure Criteria**
Include localhost origins only outside production. Assess nonce/hash-based script policy for the current Next.js build before removing `'unsafe-inline'`. **Closure:** Live header recapture confirms changes on staging.

---

### STG-05 — Backend exposes PHP version

- **Severity:** P4 Low
- **Class:** Information disclosure

**Evidence**
Observed backend responses include `x-powered-by: PHP/8.3.30`.

**Fix & Closure Criteria**
Disable `expose_php` in the active PHP configuration or remove the header at the web-server layer. **Closure:** Live header recapture confirms absence.

## Verified controls / no confirmed finding

### Signed public API

- Unsigned public API request returned `401` with `Missing required signature headers`.
- Invalid build-v1 signature returned `401` with `Invalid signature`.
- Focused middleware/fixture suite passed: **24 tests, 46 assertions**.
- `backend/app/Http/Middleware/ValidateApiSignature.php:37-163` rejects unknown key IDs, makes build-v1 GET-only, applies strict timestamp windows, binds build-v1 query/body/path, validates credential pairs in production, and uses `hash_equals()`.
- **Residual:** Runtime and build valid-signature behavior on the deployed host was not retested during this assessment. Source tests cover valid signatures, expiry, key confusion, query tampering, malformed timestamps, and credential failure. Replay inside the accepted window is an explicit protocol decision (`backend/app/Http/Middleware/ValidateApiSignature.php:159-162`).

### Authentication and rate controls

- Login/logout focused suite passed: **10 tests, 30 assertions**.
- `backend/app/Http/Controllers/Api/V1/Auth/LoginController.php:19-39` returns a shared invalid-credential message, rejects inactive users, and regenerates the session after login.
- `backend/app/Http/Controllers/Api/V1/Auth/LogoutController.php:15-18` logs out, invalidates the server session, and rotates the CSRF token.
- `AppServiceProvider.php:67-79` configures API, public-read, and 5-attempt-per-minute login limits.
- Public API focused suite passed: **11 tests, 164 assertions**.
- **Residual:** Live authenticated session rotation, logout invalidation, CSRF, role boundaries, and cookie attributes require a disposable test account.

### SQL injection

Project-owned raw queries use fixed SQL with parameter bindings or fixed driver-specific expressions. No request-controlled SQL syntax was found. Key evidence: `backend/app/Http/Controllers/Api/V1/Public/SearchController.php:36-39,69-72`, `backend/app/Support/Media/MediaUsageResolver.php:37-44`, and `backend/app/Support/Visitors/VisitorStatsService.php:182-189`.

### Command execution

Updater process calls use argv arrays. Backup and Node restart commands use exact whitelists. No shell-metacharacter injection path was found. Environment-controlled executable paths remain deployment trust inputs, not request inputs.

### Media storage-path traversal

Upload paths come from framework storage methods (`backend/app/Http/Controllers/Api/V1/Admin/MediaFileController.php:84-103`) and update requests do not expose `disk` or `path`. Direct download resolves those generated database fields. No request-controlled server filesystem traversal was found.

### Stored rich-content XSS

Backend `Post` save hooks purify content (`backend/app/Models/Post.php:19-25`), and frontend `dangerouslySetInnerHTML` sinks use `sanitizeHtml()` (`frontend/src/components/public-pages.tsx:817-820`). Focused sanitizer suite passed: **3 tests, 3 assertions**. No stored-XSS path was confirmed. Add explicit `href`/`img src` scheme regression cases because current code relies partly on `sanitize-html` defaults (`frontend/src/lib/sanitize-html.ts:34-76`).

### Updater integrity and archive path checks

- `backend/app/Jobs/RunSystemUpdate.php:79-120` downloads release metadata, artifact, checksum, and manifest, then calls both `verifyChecksum()` and `assertTarSafe()` before legacy or V2 extraction.
- `backend/app/Services/Updater/ArtifactVerifier.php:21-34` rejects absolute and `..` member names pre-extraction.
- Updater control suites passed: **43 tests, 94 assertions**.
- The earlier claim that archives were extracted without prechecks was incorrect and is withdrawn.

### CORS and cookie defaults

- `backend/config/cors.php` uses one exact `FRONTEND_URL`, no wildcard or regex pattern, and enables credentials.
- Session defaults are Secure, HttpOnly, SameSite=Lax (`backend/config/session.php:159-215`).
- Effective deployment values still require host/browser verification.

### Health timestamp

`server_time` is intentional: signature validation uses the application clock and the health endpoint exposes the same clock for skew diagnosis (`backend/app/Http/Middleware/ValidateApiSignature.php:105-110`; `backend/app/Http/Controllers/Api/V1/Public/HealthController.php`). It is not classified as a finding.

## Supply-chain trust assumptions

### T-01 — Release authenticity depends on GitHub publisher trust

`backend/app/Services/Updater/GitHubReleaseClient.php:67-76` fetches artifact and checksum through the same GitHub release trust path. SHA-256 (`backend/app/Services/Updater/ArtifactVerifier.php:9-19`) proves byte-consistency/integrity between the two retrieved files, not independent publisher identity. No detached public-key signature is verified against a known identity.

This is a documented supply-chain trust assumption, not a vulnerability absent a project requirement for independent release signing. If that requirement is adopted, sign artifact+manifest provenance and pin a verification public key on the server.

### UPD-C1 — Archive member types and link targets are not prevalidated

`backend/app/Services/Updater/ArtifactVerifier.php:21-34` validates member names but does not check `PharFileInfo::getType()`, `isLink()`, or `getLinkTarget()`. Frontend V2 (`backend/app/Services/Updater/V2/FrontendStageValidator.php:273-287`) rejects symlinks after extraction, while legacy and backend paths have different post-extraction coverage. This is a defense-in-depth gap, not a proven write outside staging.

**Separate preconditions:**
1. A malicious artifact must enter the trusted GitHub release channel.
2. An `admin_it` operator or updater CLI must initiate installation.

**Recommendation:** Reject non-file/non-directory members and validate link targets before extraction. Add production-path regression coverage through `RunSystemUpdate` and each extractor. (A flawed local `MaliciousTarTest.php` created during the audit was excluded and removed).

### UPD-C2 — GitHub asset name reaches local download path without normalization

`backend/app/Services/Updater/GitHubReleaseClient.php:58-60,83-88` selects assets by suffix and preserves GitHub metadata `name`. `backend/app/Services/Updater/ArtifactDownloader.php:24-30` concatenates that name into `storage/app/updates/downloads/{name}` without `basename()`, separator rejection, or a containment check.

This requires a release publisher (or GitHub platform weakness) to supply an asset name containing path separators; platform acceptance was not verified. Installation also requires a separate updater administrator action.

**Recommendation:** Require a fixed release filename pattern, enforce `basename($name) === $name`, reject separators/control bytes, and prove the resolved destination remains under the download directory. Add unit tests before the HTTP sink runs.

### DEP-C1 — Other audit advisories are not confirmed deployed exploit paths

- DOMPurify 3.4.0 is used only client-side to strip all RSS HTML tags (`frontend/src/components/rss-widget.tsx:13-15`); advisory-specific modes such as `IN_PLACE` were not found.
- `shadcn`/Hono tooling is present in the source production dependency tree but is not traced into the current standalone local candidate runtime. Move `shadcn` to `devDependencies` for dependency hygiene.
- Sharp 0.34.5 is packaged, but Next image optimization is disabled (`frontend/next.config.ts:98`). Upgrade transitively with Next.js.
- Current standalone artifact is a local Darwin build. A release should be built for the cPanel Linux target or verified to contain the correct native optional package.

## Blocked live checks

1. **Staging Node credential presence:** Operator stated `BACKEND_API_SHARED_SECRET` is absent. No host-derived presence-only result was obtained; host proof is pending. `BACKEND_API_BUILD_SHARED_SECRET` runtime presence is unknown and should be absent from the deployed Node process.
2. **Authenticated browser checks:** Need a disposable `admin_it` test account or operator-executed session to verify login rotation, logout invalidation, CSRF rejection/acceptance, role boundaries, and effective cookie attributes.
3. **Effective deployment values:** Confirm `FRONTEND_URL`, `SESSION_DOMAIN`, `SESSION_SECURE_COOKIE`, and the Node credential selector in the running processes.
**Note:** Certain active probes (destructive fuzzing, unauthorized live authenticated tests) against `api.pn-tanahgrogot.go.id` are intentionally out of scope because it is the shared production backend. The environment safety filter correctly halted such automated network actions. These are not "pending staging checks"; they are intentionally bypassed for safety.
```bash
node -e 'for (const k of ["BACKEND_API_SHARED_SECRET","BACKEND_API_BUILD_SHARED_SECRET"]) console.log(`${k}=${process.env[k] ? "present" : "absent"}`)'
```

Run this in the same environment definition used by the cPanel Node application, or report presence from cPanel’s environment-variable UI.

## Verification evidence

- Signature middleware and fixtures: 24 tests, 46 assertions — pass.
- Login/logout: 10 tests, 30 assertions — pass.
- Public API/rate limiting: 11 tests, 164 assertions — pass.
- Updater checksum/manifest/install controls: 43 tests, 94 assertions — pass.
- Post/content persistence: 12 tests, 91 assertions — pass.
- Frontend proxy/transport/boundary: 50 tests — pass.
- Frontend sanitizer: 3 tests — pass.
- `composer audit --locked --no-interaction` — no advisories.
- `npm audit --omit=dev --json` — 17 advisories in source install tree; deployed reachability triaged above.
