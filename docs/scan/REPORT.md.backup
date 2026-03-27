# Project Scan Report — PN Tanah Grogot Web CMS

**Date**: 2026-03-27
**Scanner**: Kilo (Automated)
**Branch**: master (recommend creating `chore/full-project-scan` before applying fixes)
**PHP**: 8.5.4 | **Node**: 25.8.2 | **Laravel**: 12.54.1 | **Next.js**: 16.1.6 | **Filament**: 4.8.4

---

## Executive Summary

- **Total findings**: 20
- **Critical**: 0 | **High**: 3 | **Medium**: 13 | **Low**: 7 | **Info**: 0
- **Estimated remediation effort**: 5-8 days
- **Top 3 risks**:
  1. No rate limiting on any API endpoint (all 14 routes unthrottled)
  2. Filament login has no brute-force protection (predictable NIP values)
  3. Missing security headers in Apache config and Next.js config

### What's Good

- No hardcoded secrets in source code; `.env` files properly gitignored
- All 9 Filament resources have complete authorization via `AdminAccess`
- Clean codebase: no `console.log`, no `any` types, no TODO/FIXME markers
- Well-structured ops deployment scripts (deploy, smoke check, supervisor, systemd)
- Frontend uses Server Components correctly; no unnecessary `'use client'`
- All models use `$fillable` (no `$guarded` exposure)
- No raw SQL or `DB::raw()` usage — all queries use Eloquent
- Preview endpoints use signed URLs (good auth model)

### Scope Limitations

- **Dynamic testing not performed**: Both backend (port 8000) and frontend (port 3000) servers were not running during the scan. API endpoint testing, Lighthouse, Playwright, and OWASP ZAP scans were skipped.
- **PHPStan not installed**: Static analysis tool was not added to the project (would require `composer require --dev`).
- **ESLint timed out**: Frontend lint check did not complete (>3 minutes).
- **Test suites not runnable**: Both `php artisan test` and `npm run test` timed out in the current environment.

---

## Findings

### HIGH-001: No Rate Limiting on API Endpoints

- **File(s)**: `backend/bootstrap/app.php:22-24`
- **Description**: The `withMiddleware()` callback is empty. No `ThrottleRequests` middleware, no rate limiting, no CORS middleware applied to any route. No `app/Http/Middleware/` directory exists.
- **Impact**: All 14 public API endpoints are unthrottled. `POST /v1/public/visitors` (the only write endpoint) can be flooded. Search and filter endpoints can be abused for database load amplification.
- **Evidence**: `->withMiddleware(function (Middleware $middleware): void { // })`
- **Fix**: Apply `ThrottleRequests` middleware to API routes. Rate-limit `POST /visitors` at minimum (e.g., 60/min per IP). Add `api` rate limit group to `RouteServiceProvider` or configure in `bootstrap/app.php`.
- **Effort**: 2-4 hours

### HIGH-002: Filament Login Has No Brute-Force Protection

- **File(s)**: `backend/app/Filament/Pages/Auth/Login.php`
- **Description**: Custom NIP-based login extends Filament's `Login` page with no rate limiting override. No `shouldRateLimit()`, `getRateLimitKey()`, or `RateLimiter::hit()` calls.
- **Impact**: Unlimited login attempts allowed. NIP values (employee IDs) are predictable, enabling credential-stuffing and brute-force attacks against the admin panel.
- **Evidence**: Login page only overrides `getEmailFormComponent()`, `getCredentialsFromFormData()`, and `throwFailureValidationException()`. Error message is generic (good), but unlimited attempts negate this.
- **Fix**: Override `getRateLimitKey()` to throttle by IP + NIP, or add `RateLimiter::hit()` in a custom `authenticate()` override. Example: 5 attempts per minute per NIP.
- **Effort**: 1-2 hours

### HIGH-003: No CORS Configuration

- **File(s)**: No `backend/config/cors.php` exists
- **Description**: Laravel's CORS config file is absent. The API uses default Laravel CORS behavior, which varies by version and may be permissive.
- **Impact**: Unknown CORS policy. If default is permissive, any origin can make cross-origin API requests. If restrictive, the frontend may have CORS issues in production.
- **Fix**: Create `config/cors.php` with explicit `allowed_origins` restricted to the frontend domain. Add `HandleCors` middleware.
- **Effort**: 1-2 hours

---

### MEDIUM-001: SearchController Has No Input Validation

- **File(s)**: `backend/app/Http/Controllers/Api/V1/Public/SearchController.php:14-31`
- **Description**: Search uses `LIKE "%{$term}%"` on `title`, `excerpt`, `content` columns. No validation on the `?q=` parameter — no min/max length, no sanitization.
- **Impact**: Full table scans on unindexed LIKE queries. Extremely long search terms could cause memory issues. No minimum length means single-character searches hit the DB.
- **Fix**: Add validation: `q => ['required', 'string', 'min:2', 'max:255']`. Consider adding a full-text index.
- **Effort**: 30 minutes

### MEDIUM-002: Visitor Controller Stores PII Without Retention Policy

- **File(s)**: `backend/app/Http/Controllers/Api/V1/Public/VisitorController.php:20-31`
- **Description**: Every page visit records IP address, user agent, path, and referer. No data retention or cleanup mechanism exists in the codebase.
- **Impact**: PII accumulation without cleanup. For a government site, this may have regulatory implications (Indonesian data protection).
- **Fix**: Add a scheduled cleanup job to delete visitor events older than N days. Document retention policy.
- **Effort**: 1-2 hours

### MEDIUM-003: HomepagePayload Makes 15+ Separate Queries

- **File(s)**: `backend/app/Support/HomepagePayload.php:20-88`
- **Description**: The `make()` method executes ~15 separate queries (settings, applications, navigation, posts by category, statistics, gallery, surveys, visitor stats, RSS, YouTube, SIPP, integration health).
- **Impact**: Homepage load triggers 15+ DB round trips. No caching layer.
- **Fix**: Add `Cache::remember('homepage', 60, fn() => ...)`.
- **Effort**: 1-2 hours

### MEDIUM-004: No Validation on Filter Parameters

- **File(s)**: `ApplicationController`, `CaseStatisticController`, `JadwalSidangController`
- **Description**: These controllers accept query parameters via `$request->string()` without validation rules.
- **Fix**: Add validation: `location => 'nullable|string|max:50'`, `period => 'nullable|string|max:20'`, etc.
- **Effort**: 1 hour

### MEDIUM-005: Integration Services Have No Retry Logic

- **File(s)**: `backend/app/Support/Integrations/RssSyncService.php`, `YoutubeSyncService.php`, `SippSyncService.php`
- **Description**: All sync services use `Http::timeout(20)->get($url)->throw()` with no retry on failure.
- **Impact**: Transient network failures cause permanent sync failure until the next scheduled run.
- **Fix**: Add `Http::retry(3, 100)->timeout(20)->get($url)`.
- **Effort**: 30 minutes

### MEDIUM-006: Frontend Visitor Proxy Has Weak Validation

- **File(s)**: `frontend/src/app/api/visitors/route.ts:5-23`
- **Description**: The Next.js API route checks for `path` presence but doesn't validate length, format, or sanitize the referer before forwarding to the backend.
- **Fix**: Add path length check, URL format validation, referer sanitization.
- **Effort**: 30 minutes

### MEDIUM-007: No Laravel Policy Classes

- **File(s)**: `backend/app/Policies/` (does not exist)
- **Description**: All authorization is done via Filament's static `can*()` methods. No Laravel Policy classes exist.
- **Impact**: Authorization logic cannot be reused outside Filament (API routes, commands).
- **Fix**: Create Policy classes for models that may be exposed via API.
- **Effort**: 2-3 hours

### MEDIUM-008: API Client Has No Timeout

- **File(s)**: `frontend/src/lib/cms-client.ts:82-94`
- **Description**: The `requestJson` function uses `fetch()` without a timeout. If the backend is slow, requests hang indefinitely, blocking Server Component rendering.
- **Fix**: Add `AbortController` with 10-second timeout.
- **Effort**: 1 hour

### MEDIUM-009: API Client Silently Swallows Errors

- **File(s)**: `frontend/src/lib/cms-client.ts:128-318`
- **Description**: Most API functions return empty defaults on failure. API errors are invisible — pages render with blank data.
- **Fix**: Log errors in production. Consider returning error states to components.
- **Effort**: 1-2 hours

### MEDIUM-010: No Error Boundaries in Public Layout

- **File(s)**: `frontend/src/app/(public)/layout.tsx`
- **Description**: The public layout wraps 15+ pages with no error boundary. A single page error crashes all public pages.
- **Fix**: Add `<ErrorBoundary>` at route group level.
- **Effort**: 1 hour

### MEDIUM-011: Missing Security Headers

- **File(s)**: `ops/apache/web-cms-vhost.conf.example`, `frontend/next.config.ts`
- **Description**: No security headers in Apache vhost (no HSTS, X-Content-Type-Options, X-Frame-Options, CSP, Referrer-Policy). Next.js config has `poweredByHeader: false` (good) but no `headers()` config.
- **Fix**: Add security headers to Apache vhost and/or Next.js config.
- **Effort**: 1-2 hours

### MEDIUM-012: Incomplete Smoke Check Coverage

- **File(s)**: `ops/scripts/smoke-check.sh`
- **Description**: Only tests 5 endpoints out of 14 API routes. Missing: posts, search, gallery, visitors POST, case-statistics, surveys, applications.
- **Fix**: Extend smoke check to cover all API routes.
- **Effort**: 30 minutes

### MEDIUM-013: No License File

- **Description**: No LICENSE file in the repository root.
- **Fix**: Add appropriate license (government site may need specific public domain declaration).
- **Effort**: 15 minutes

### MEDIUM-014: No Privacy Policy Page

- **Description**: Site collects visitor data but has no privacy policy page.
- **Fix**: Create `/kebijakan-privasi` page.
- **Effort**: 2-4 hours (content needed)

---

### LOW-001: Pint Code Style Violations (38 issues)

- **Description**: 38 violations across 164 files (mostly `ordered_imports`, `fully_qualified_strict_types`).
- **Fix**: Run `./vendor/bin/pint --fix`.
- **Effort**: 15 minutes (automated)

### LOW-002: SoftDeletes on Post Model Only

- **File(s)**: `backend/app/Models/Post.php:15`
- **Description**: Only `Post` uses `SoftDeletes`. All other models use hard deletes.
- **Fix**: Evaluate which models need soft deletes.
- **Effort**: 1-2 hours

### LOW-003: TypeScript Errors in Scan Scripts

- **File(s)**: `frontend/scripts/run-scan.ts`, `frontend/src/lib/scan/security-scanner.ts`
- **Description**: Type errors in scan-related tooling (not production code). `SecurityCheckResult` type missing `recommendation` property.
- **Fix**: Fix type definitions or remove unused scan scripts.
- **Effort**: 1 hour

### LOW-004: No Form Request Classes

- **Description**: Only `VisitorController` has inline validation. No dedicated Form Request classes exist.
- **Fix**: Create Form Request classes as a pattern for future controllers.
- **Effort**: 1-2 hours

### LOW-005: PHP Version Mismatch in Apache Config

- **File(s)**: `ops/apache/web-cms-vhost.conf.example:53`
- **Description**: References `php8.3-fpm.sock` but project requires 8.2+.
- **Fix**: Update to match production PHP version.
- **Effort**: 5 minutes

### LOW-006: .env.example Has APP_DEBUG=true

- **File(s)**: `backend/.env.example:4`
- **Description**: Default is `APP_DEBUG=true`. Easy to forget to change in production.
- **Fix**: Add prominent comment or change default.
- **Effort**: 5 minutes

### LOW-007: No API Documentation

- **Description**: 14 API endpoints with no documentation.
- **Fix**: Generate OpenAPI spec or create `docs/API.md`.
- **Effort**: 3-5 hours

---

## Phase Summary Tables

### Static Analysis Summary

| Category | Critical | High | Medium | Low |
|----------|----------|------|--------|-----|
| PHP Backend | 0 | 3 | 7 | 3 |
| TypeScript Frontend | 0 | 0 | 4 | 1 |
| Dependencies | 0 | 0 | 0 | 0 |
| Secrets | 0 | 0 | 0 | 0 |
| Infrastructure | 0 | 0 | 2 | 2 |

### Dynamic Analysis Summary

| Category | Critical | High | Medium | Low |
|----------|----------|------|--------|-----|
| API Endpoints | — | — | — | — |
| Frontend Runtime | — | — | — | — |
| Security | — | — | — | — |
| Performance | — | — | — | — |

*Dynamic analysis was not performed — servers were not running.*

---

## Remediation Roadmap

| Week | Focus | Findings | Effort |
|------|-------|----------|--------|
| Week 1 | Critical security | HIGH-001 (rate limiting), HIGH-002 (brute force), HIGH-003 (CORS) | 1 day |
| Week 1 | Input validation | MEDIUM-001 (search), MEDIUM-004 (filters), MEDIUM-006 (visitor proxy) | 0.5 day |
| Week 2 | Performance | MEDIUM-003 (homepage cache), MEDIUM-008 (fetch timeout), MEDIUM-005 (retry logic) | 1 day |
| Week 2 | Resilience | MEDIUM-009 (error handling), MEDIUM-010 (error boundaries) | 0.5 day |
| Week 3 | Infrastructure | MEDIUM-011 (security headers), MEDIUM-012 (smoke check), LOW-005/006 | 0.5 day |
| Week 3 | Compliance | MEDIUM-013 (license), MEDIUM-014 (privacy policy), MEDIUM-002 (data retention) | 1 day |
| Month 2 | Code quality | LOW-001 (Pint), LOW-002 (soft deletes), LOW-003 (TS errors), LOW-004 (Form Requests) | 1 day |
| Backlog | Documentation | LOW-007 (API docs), MEDIUM-007 (policies) | 2-3 days |

---

## Recommended CI Pipeline

Create `.github/workflows/ci.yml`:

```yaml
name: CI
on: [push, pull_request]
jobs:
  backend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: shivammathur/setup-php@v2
        with: { php-version: '8.2' }
      - run: cd backend && composer install --no-progress
      - run: cd backend && ./vendor/bin/pint --test
      - run: cd backend && php artisan test --parallel
  frontend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - run: cd frontend && npm ci
      - run: cd frontend && npm run lint
      - run: cd frontend && npx tsc --noEmit
      - run: cd frontend && npm run test
      - run: cd frontend && npm run build
```

---

## Output Files

```
docs/scan/
├── discovery/
│   ├── backend-tree.md
│   ├── frontend-tree.md
│   ├── api-endpoints.md
│   └── env-matrix.md
├── static-analysis/
│   ├── php-findings.md
│   ├── typescript-findings.md
│   └── secrets-scan.md
├── infrastructure/
│   └── deployment-audit.md
├── documentation/
│   └── doc-gaps.md
└── REPORT.md                    ← this file
```
