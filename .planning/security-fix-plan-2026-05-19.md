# Security Fix Plan — 2026-05-19

Status: awaiting user approval. Do not execute until approved.
Audit report: `.planning/security-audit-2026-05-19.md`

## Batch P0 — deploy blockers

### 1. Block inactive users
Files:
- `backend/app/Http/Controllers/Api/V1/Auth/LoginController.php`
- `backend/app/Http/Middleware/RequireAdminRole.php`
- backend auth/admin tests

Implementation:
- After successful `attempt()`, if `! $user->is_active`: logout, invalidate/regenerate session/token, throw validation error.
- In admin middleware: reject inactive user with 403.
- Add regression tests:
  - inactive user cannot login
  - inactive session/user cannot access admin API

Verify:
- `cd backend && php artisan test --filter=LoginTest`
- `cd backend && php artisan test --filter=AdminAuthorizationTest`

### 2. Require signed previews
Files:
- `backend/routes/api.php`
- preview tests

Implementation:
- Add `signed` middleware to `/api/v1/public/previews/posts/{post}` and `/pages/{post}`.
- Preserve existing `api.signature` HMAC group.
- Add tests:
  - unsigned preview returns 403
  - expired/tampered signature returns 403
  - valid generated preview URL returns 200

Verify:
- `cd backend && php artisan test --filter=PreviewApiTest`

### 3. Patch critical/high frontend deps
Files:
- `frontend/package.json`
- `frontend/bun.lock`
- sanitizer tests if present/added

Implementation:
- Prefer targeted upgrade: `bun audit fix` if lockfile-only safe.
- Ensure `sanitize-html` patched beyond vulnerable range.
- Ensure Next.js patched beyond audit vulnerable ranges.
- Add sanitizer regression test for `<xmp><script>...`.

Verify:
- `cd frontend && bun audit`
- `cd frontend && bun run test -- --run`
- `cd frontend && bun run build`

## Batch P1 — high risk hardening

### 4. Remove production credential/body console logs
Files:
- `frontend/src/lib/cms-admin-client.ts`

Implementation:
- Remove logs that print cookies, CSRF, headers, response bodies.
- If needed, keep safe `console.error` only in non-production and never include secrets/body.

Verify:
- grep `cms-admin-client.ts` for `document.cookie`, `Token extracted`, `headers`, `Body`, raw `console.log`.
- `cd frontend && bun run lint`

### 5. WordPress REST importer SSRF guard
Files:
- `backend/app/Http/Controllers/Api/V1/Admin/WordPressImportController.php`
- importer service/helper
- tests

Implementation:
- Validate URL scheme http/https.
- Resolve hostname; reject private/reserved/link-local/loopback IPs for IPv4/IPv6.
- Optional allowlist for known domain(s).
- Apply same guard to analyze/dry-run/import paths.

Verify:
- tests for localhost/private IP blocked.
- valid old WP host accepted.

### 6. Legacy XML importer XXE guard
Files:
- `backend/app/Support/Imports/WordPressImporter.php`
- tests

Implementation:
- Use `LIBXML_NOCDATA | LIBXML_NONET`.
- Consider `libxml_use_internal_errors(true)` and reject parse failures safely.

Verify:
- unit test with external entity.

### 7. Collections admin_it authorization
Files:
- `backend/routes/api.php`
- `backend/app/Http/Controllers/Api/V1/Admin/CollectionController.php`
- tests

Implementation options:
- Preferred: wrap all collection routes in `->middleware('admin.role:admin_it')` because route comment says admin_it only.
- Also add explicit `$this->authorize()` in mutation methods if missing.

Verify:
- staff_humas 403 for collection create/update/delete/media mutations.
- admin_it still 200/201.

### 8. CSP production hardening
Files:
- `frontend/next.config.ts` or middleware header generation

Implementation:
- Remove `unsafe-eval` in production CSP.
- Remove `unsafe-inline` if feasible via nonce/hash; if not feasible immediately, gate/track as residual risk.
- Add HSTS + Permissions-Policy if deployed behind HTTPS.

Verify:
- `bun run build`
- curl headers in production/standalone.

### 9. Trust proxy config
Files:
- `backend/bootstrap/app.php`
- `.env.example` / ops docs if needed

Implementation:
- Use env-configured trusted proxies instead of `'*'` in production.
- Keep dev ergonomics if needed.

Verify:
- tests/config inspection; manual deploy config.

### 10. DB backup password process leak
Files:
- backup command/service class
- tests if feasible

Implementation:
- Use temp defaults-extra-file chmod 0600 or Process env `MYSQL_PWD`.
- Ensure temp file cleanup in finally block.

Verify:
- backup command succeeds locally/test double.
- no password in command string.

## Batch P2 — medium hardening

11. Replace raw restore fetch with `adminRequest`/`restoreFile`.
12. Add MIME allowlist to inline attachment uploads.
13. Force iframe sandbox/src allowlist in sanitizer.
14. Add noopener/noreferrer to classic preview `window.open`.
15. Decide updater package signature: implement or remove misleading config.
16. Escape SQL LIKE wildcards in search helpers.
17. Generic admin sync error messages; log details server-side.
18. Tighten CORS methods/headers.
19. Remove hardcoded dev IP/localhost fallbacks from production paths.

## Final gate

Run:

```bash
cd /Users/macbook/Developer/php/web-cms/backend
composer audit
php artisan test
./vendor/bin/pint --test
php artisan route:cache
php artisan config:cache

cd /Users/macbook/Developer/php/web-cms/frontend
bun audit
bun run lint
bun run test
bun run build
```

Deploy unblocked only when:
- P0 fixed + tests pass.
- P1 high-risk fixed or explicitly accepted with mitigation.
- Production env rotated/reviewed:
  - `APP_ENV=production`
  - `APP_DEBUG=false`
  - strong `APP_KEY`
  - strong DB password
  - strong `API_SHARED_SECRET`
  - rotated Honcho key
  - `SESSION_ENCRYPT=true`
  - `SESSION_SECURE_COOKIE=true`
  - `.env chmod 600`
