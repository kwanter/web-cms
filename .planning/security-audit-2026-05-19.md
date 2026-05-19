# Security Audit — 2026-05-19

Scope: Laravel backend, Next.js frontend, ops/deploy/integrations/secrets.
Mode: audit only; no app files modified.
Repo: /Users/macbook/Developer/php/web-cms

## Executive verdict

BLOCK production deploy until P0/P1 fixed.

Main blockers:
1. Inactive users can still login/use admin API.
2. Public preview API exposes draft/unpublished content when ID known.
3. Frontend dependency audit has 1 critical package vuln (`sanitize-html`) + high Next.js advisories.
4. Frontend admin client logs cookies/CSRF/API bodies to browser console.
5. Local `.env` contains real/weak secrets that must be rotated before prod.

## Baseline

- Repo root verified: `/Users/macbook/Developer/php/web-cms`
- Branch command returned repo status; only Atlas memory files dirty:
  - `.atlas/atlas.db-shm`
  - `.atlas/atlas.db-walmaster`
- Composer audit: PASS, 0 advisories.
- bun audit: FAIL, 9 vulns total: 1 critical, 2 high, 6 moderate.
- `.env` files not committed in git history: `git log --all -- .env backend/.env frontend/.env --oneline` returned empty.
- gitleaks/trufflehog unavailable in PATH; fallback grep + `.env` inspection performed.

## Findings

### P0 / Critical

#### SEC-001 — Inactive users can authenticate and use admin API
Severity: Critical
OWASP: A07 Identification/Auth Failures, A01 Broken Access Control
Evidence:
- `backend/app/Http/Controllers/Api/V1/Auth/LoginController.php:19` authenticates with `Auth::guard('web')->attempt($request->validated())`.
- `backend/app/Http/Controllers/Api/V1/Auth/LoginController.php:27-28` updates login timestamp without checking `is_active`.
- `backend/app/Http/Middleware/RequireAdminRole.php:30` checks role only; no `is_active` check.
Impact:
- Admin deactivation does not revoke API access if password/session valid.
Exploit path:
- Set a user `is_active=false`, then login via `/api/v1/auth/login` or keep existing session and call `/api/v1/admin/*`.
Fix:
- After successful login, reject inactive user and logout/session invalidate.
- In `RequireAdminRole`, require `$user->is_active === true`.
Verification:
- Add tests: inactive user cannot login; inactive existing session gets 403 on admin route.

#### SEC-002 — Public preview endpoints expose drafts/unpublished content
Severity: Critical
OWASP: A01 Broken Access Control
Evidence:
- `backend/routes/api.php:181-184` preview routes are inside public HMAC group but lack Laravel `signed` middleware.
- `backend/app/Http/Controllers/Api/V1/Public/PreviewPostController.php:15-24` returns any post payload without signature validation.
Impact:
- Anyone able to make valid public API requests (frontend/server path) can enumerate IDs and fetch drafts/previews.
Exploit path:
- GET `/api/v1/public/previews/posts/{id}` with valid API HMAC but without temporary URL signature.
Fix:
- Add `signed` middleware to both preview routes, or validate Laravel temporary signature in controller.
- Ensure frontend/admin preview keeps query string intact.
Verification:
- Existing `PreviewApiTest` plus new unsigned-preview 403 tests.

#### SEC-003 — Critical frontend dependency vuln: sanitize-html <=2.17.3
Severity: Critical
OWASP: A06 Vulnerable/Outdated Components, A03 XSS
Evidence:
- `frontend/package.json:56` has `sanitize-html: ^2.17.3`.
- `bun audit --json` reports GHSA-rpr9-rxv7-x643: default XSS via `<xmp>` raw-text passthrough.
Impact:
- Sanitization bypass can lead to stored XSS in public/CMS-rendered content.
Fix:
- Run safe dependency bump/audit fix; verify lockfile selects patched sanitize-html.
- Add regression sanitizer test for `<xmp>` payload.
Verification:
- `bun audit`
- targeted sanitizer tests
- `bun run build`

### P1 / High

#### SEC-004 — Next.js high advisories in deployed framework version
Severity: High
OWASP: A06 Vulnerable/Outdated Components
Evidence:
- `frontend/package.json:48` has `next: ^16.0.0`.
- `bun audit` reports multiple Next.js advisories; fixed versions around `>=16.2.6` per audit ranges.
Notable risk:
- Middleware/proxy bypass
- SSRF via WebSocket upgrades
- DoS in Server Components/Image Optimization
Fix:
- Upgrade Next.js to patched version via `bun audit fix` or explicit version bump.
Verification:
- `bun audit`
- `bun run build`
- smoke `/cms/dashboard` middleware auth.

#### SEC-005 — Frontend admin client logs cookies/CSRF/API bodies
Severity: High
OWASP: A02 Cryptographic Failures / Sensitive Data Exposure
Evidence:
- `frontend/src/lib/cms-admin-client.ts` contains unconditional console logging around CSRF/cookies/headers/body.
- Reported examples: `document.cookie`, token substrings, request headers, response body snippets.
Impact:
- Browser console can expose session cookies/CSRF tokens/API data; dangerous in shared/admin machines and production.
Fix:
- Remove all credential/body debug logs or gate behind `NODE_ENV !== 'production' && explicit debug flag`.
Verification:
- grep: no `console.log` in `cms-admin-client.ts` except guarded safe errors.

#### SEC-006 — WordPress REST importer SSRF surface
Severity: High
OWASP: A10 SSRF
Evidence:
- `backend/routes/api.php:103-110` WordPress import is admin_it-only.
- `WordPressImportController` accepts `base_url` as user-supplied URL and importer fetches it.
Impact:
- Compromised/admin_it account can probe internal network/cloud metadata.
Fix:
- Reject localhost/private/link-local IPs after DNS resolution.
- Optional allowlist: known old domain(s), e.g. pn-tanahgrogot.go.id.
Verification:
- tests for 127.0.0.1, 10/8, 172.16/12, 192.168/16, 169.254/16, IPv6 loopback.

#### SEC-007 — Legacy WordPress XML importer missing LIBXML_NONET
Severity: High
OWASP: A05 Security Misconfiguration / XXE
Evidence:
- `WordPressImporter.php` uses `simplexml_load_string(..., LIBXML_NOCDATA)` without `LIBXML_NONET`.
Impact:
- Malicious XML may trigger network entity fetches / XXE class risk.
Fix:
- Use `LIBXML_NOCDATA | LIBXML_NONET`; ensure entity loader disabled patterns remain safe.
Verification:
- unit test with external entity; assert no network read/parse rejects.

#### SEC-008 — Collections create routes not admin_it-restricted at route layer
Severity: High
OWASP: A01 Broken Access Control
Evidence:
- `backend/routes/api.php:127-131` comment says admin_it only, but routes have no `admin.role:admin_it` middleware.
- Controller/policy may partially cover some methods; route-level intent mismatches comment.
Impact:
- staff_humas may reach collection mutation paths if controller misses policy checks.
Fix:
- Add route middleware `admin.role:admin_it` to all collections routes or enforce explicit policy in every mutation.
Verification:
- staff_humas gets 403 for create/add/remove collection media.

#### SEC-009 — CSP allows unsafe-inline + unsafe-eval
Severity: High
OWASP: A05 Security Misconfiguration, A03 XSS
Evidence:
- `frontend/next.config.ts` has `script-src 'self' 'unsafe-inline' 'unsafe-eval'`.
Impact:
- CSP is present but weak; XSS impact higher.
Fix:
- Remove `unsafe-eval` for production; replace inline script allowance with nonce/hash strategy if possible.
- If Next dev needs eval, gate by env.
Verification:
- build still passes; CSP header tested in prod mode.

#### SEC-010 — Secrets in local env must be rotated before prod
Severity: High/Critical operational blocker
Evidence:
- `backend/.env` contains `DB_PASSWORD=fendy123`.
- `backend/.env` and `frontend/.env` contain same Honcho API key.
- `API_SHARED_SECRET=testapikey` exists in dev env/test fallback contexts.
Impact:
- If copied to production, predictable DB/shared secrets and leaked third-party key.
Fix:
- Rotate DB password, Honcho key, production API shared secret.
- Ensure production `.env` never uses dev values.
Verification:
- `ops/scripts/env-validator.sh` plus manual production env review.

#### SEC-011 — Trust all proxies enables IP spoof/rate-limit bypass behind proxy
Severity: High/Medium depending deployment
Evidence:
- `backend/bootstrap/app.php` uses `trustProxies(at: '*')`.
Impact:
- Spoofed `X-Forwarded-For` can affect client IP/rate limits/logging if direct access possible.
Fix:
- Configure trusted proxy IP(s) via env or cPanel/Apache only; block direct PHP app access.
Verification:
- request with spoofed XFF does not change trusted client IP unless from trusted proxy.

#### SEC-012 — mysqldump password passed via process argv
Severity: High
Evidence:
- `BackupDatabase.php` builds command with `--password=...`.
Impact:
- DB password visible to local process list during backup.
Fix:
- Use temporary `--defaults-extra-file` with 0600 perms or `MYSQL_PWD` env passed to Process.
Verification:
- process list during backup does not show password.

### P2 / Medium

#### SEC-013 — POST restore uses raw fetch without CSRF header
Severity: Medium
Evidence:
- `frontend/src/components/cms/quick-actions-dropdown.tsx` uses direct `fetch(.../restore, { method:'POST', credentials:'include' })`.
Impact:
- Inconsistent CSRF handling; likely fails or weakens mutation safety.
Fix:
- Use existing `restoreFile()` / `adminRequest()` path.
Verification:
- restore works; request includes `X-XSRF-TOKEN`.

#### SEC-014 — Inline attachment upload lacks MIME allowlist
Severity: Medium
Evidence:
- `PostController::uploadInlineAttachment()` validates `file|max` but no `mimes` allowlist.
Impact:
- Admin can upload risky file types to public storage if served by web server.
Fix:
- Restrict to image/video/pdf/doc types required by product; reject php/html/svg unless sanitized/served as attachment.
Verification:
- test `.php`/`.html` rejected.

#### SEC-015 — iframe sanitizer allows sandbox attr but does not force sandbox
Severity: Medium
Evidence:
- `frontend/src/lib/sanitize-html.ts` allows `iframe`; sandbox is allowed attr but optional.
Impact:
- Stored content can embed unsandboxed third-party iframe.
Fix:
- Force sandbox/referrerpolicy/allowlist src host through transformTags or remove iframe except known providers.
Verification:
- sanitizer test: iframe without sandbox gets safe sandbox or removed.

#### SEC-016 — Preview/window.open missing noopener in classic editors
Severity: Medium
Evidence:
- `post-editor.tsx`, `page-editor.tsx` use `window.open(url, '_blank')`.
Impact:
- Reverse tabnabbing/opener risk.
Fix:
- Use `window.open(url, '_blank', 'noopener,noreferrer')`.
Verification:
- grep for unsafe window.open.

#### SEC-017 — Updater backup command shell surface
Severity: Medium
Evidence:
- `UPDATER_BACKUP_COMMAND` executed via shell commandline.
Impact:
- If env compromised, command execution; admin_it-triggered.
Fix:
- Whitelist fixed backup command or array-based Process; document env as trusted root-equivalent.
Verification:
- tests for rejected unexpected command if implemented.

#### SEC-018 — Package signing config exists but not enforced
Severity: Medium
Evidence:
- updater has public key config, artifact verifier uses SHA256 checksum only.
Impact:
- HTTPS + GitHub private repo mitigates, but checksum alone does not authenticate artifact publisher.
Fix:
- Implement Ed25519/signature verification or remove misleading config and document checksum-only.
Verification:
- tampered package/checksum/signature tests.

### P3 / Low / Hardening

- LIKE wildcard `%`/`_` not escaped in search fields.
- Some admin sync errors return raw exception messages.
- CORS uses wildcard methods/headers though origin restricted.
- Hardcoded `allowedDevOrigins` IP in `next.config.ts`.
- Hardcoded localhost API fallbacks in client components.
- Sanitizer wildcard allows `id` globally; DOM clobbering hardening recommended.
- `rel="noreferrer"` should consistently be `rel="noopener noreferrer"`.
- `APP_DEBUG=true`, session secure/encrypt false in local `.env`; acceptable dev but must not reach production.

## False positives / corrections

- `User::$fillable` excludes `role`; prior subagent called this both fragile and permissive. Actual Laravel behavior with explicit `$fillable` means role create/update may be silently ignored, causing user-management bugs. Not a privilege-escalation security flaw by itself. Fix alongside tests if user CRUD currently broken.
- `.env` files are not tracked in git history; secrets are local operational risk, not repo leak. Still rotate anything real before prod.
- HMAC `testapikey` in `phpunit.xml` is acceptable for testing only; dangerous only if copied/fallbacked into prod env.

## Pass areas

- Composer audit clean.
- Public API HMAC middleware exists, body hash + timestamp + `hash_equals`, production fail-closed if secret missing.
- Login throttle exists.
- Sanctum token expiration previously configured.
- Most uploads have MIME/size validation.
- HTMLPurifier used server-side for posts.
- RSS/YouTube/SIPP XML paths mostly use `LIBXML_NONET`; SIPP has host validation.
- Admin routes globally require `web`, `auth:sanctum`, `admin.role`, `throttle:api`.
- Settings/users/system-updates/WordPress import are admin_it-only at route layer.
- cPanel deploy docs include `APP_DEBUG=false`, `SESSION_ENCRYPT=true`, `SESSION_SECURE_COOKIE=true`, `chmod 600 .env`.
- Updater excludes `.env`, storage, public/storage; has checksum and path traversal checks.

## Recommended fix order

Batch P0:
1. Inactive login/admin middleware block.
2. Preview signed middleware + tests.
3. bun audit critical/high dependency upgrades + sanitizer regression.

Batch P1:
4. Remove/gate frontend debug logs.
5. WordPress REST SSRF guard.
6. XML `LIBXML_NONET` legacy importer.
7. Collection route/admin_it authorization.
8. CSP production hardening.
9. Trust proxy config.
10. Backup DB password handling.

Batch P2:
11. Raw fetch CSRF restore.
12. Inline upload MIME allowlist.
13. Force iframe sandbox/source restrictions.
14. noopener window.open.
15. Updater signature/backup hardening.

Final verification:
- `cd backend && composer audit && php artisan test && ./vendor/bin/pint --test && php artisan route:cache && php artisan config:cache`
- `cd frontend && bun audit && bun run lint && bun run test && bun run build`
- targeted security tests for each fixed finding.

## Deploy gate

Current status: BLOCKED.
Minimum deploy unblock: SEC-001, SEC-002, SEC-003, SEC-004, SEC-005, SEC-010 fixed/rotated and verified.
