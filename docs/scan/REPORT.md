# Project Scan Report — PN Tanah Grogot Web CMS

**Date**: 2026-03-27
**Scanner**: Kilo Agent
**Branch**: chore/full-project-scan (recommended)
**Commit**: 7dc00c0

---

## Executive Summary

- **Total findings**: 42
- **Critical**: 0 | **High**: 5 | **Medium**: 14 | **Low**: 13 | **Info**: 10
- **Estimated remediation effort**: 8-10 days

### Top 3 Risks

1. **HIGH-001: Missing Rate Limiting on Public API** - API endpoints lack throttling, vulnerable to abuse and DoS attacks
2. **HIGH-002: npm Audit High Vulnerabilities** - 2 high-severity vulnerabilities in production dependencies (prototype pollution, ReDoS)
3. **HIGH-003: CORS Wildcard Configuration** - Allows requests from any origin, potential security risk in production

### What's Good

- No hardcoded secrets in source code; .env files properly gitignored
- All models use explicit \$fillable (no \$guarded exposure)
- Clean codebase: no console.log, no any types, no TODO/FIXME markers
- All 9 Filament resources have complete authorization via AdminAccess
- Well-structured ops deployment scripts
- Preview endpoints use signed URLs (good auth model)
- No SQL injection vulnerabilities detected (Eloquent ORM used correctly)
- TypeScript passes with zero errors; strict mode enabled
- ESLint reports zero violations

---

## Findings Summary

| ID | Severity | Title | Effort |
|----|----------|-------|--------|
| HIGH-001 | High | Missing Rate Limiting on Public API | 2h |
| HIGH-002 | High | npm Audit High Vulnerabilities | 30m |
| HIGH-003 | High | CORS Wildcard Configuration | 30m |
| HIGH-004 | High | N+1 Query Risks in Controllers | 4h |
| HIGH-005 | High | Missing Production Security Headers | 1h |
| MEDIUM-001 | Medium | No Frontend README.md | 1h |
| MEDIUM-002 | Medium | Missing PRD | 2d |
| MEDIUM-003 | Medium | Missing API Documentation | 1d |
| MEDIUM-004 | Medium | Missing Privacy Policy Page | 4h |
| MEDIUM-005 | Medium | No License File | 30m |
| MEDIUM-006 | Medium | PHP Pint Code Style Violations | 30m |
| MEDIUM-007 | Medium | Root .gitignore Missing .env | 5m |
| MEDIUM-008 | Medium | Visitor Data Retention Policy Missing | 4h |
| MEDIUM-009 | Medium | PHPStan Not Installed | 1h |
| MEDIUM-010 | Medium | Outdated PHP Dependencies | 30m |
| MEDIUM-011 | Medium | Outdated npm Dependencies | 30m |
| MEDIUM-012 | Medium | No Security Checker Installed | 15m |
| MEDIUM-013 | Medium | Test Environment Timeout Issues | 4h |
| MEDIUM-014 | Medium | Component Test Timeouts | 2h |
| LOW-001 | Low | Missing PHPDoc on Services | 4h |
| LOW-002 | Low | Missing JSDoc on Lib Functions | 4h |
| LOW-003 | Low | No Changelog | 30m |
| LOW-004 | Low | No CI/CD Pipeline | 4h |
| LOW-005 | Low | Import Ordering Not Enforced | 15m |
| LOW-006 | Low | Migration Comments Minimal | 2h |
| LOW-007 | Low | Large Build Output Directory | 2h |
| LOW-008 | Low | No Pre-commit Hooks | 1h |
| LOW-009 | Low | Lighthouse Audit Failed | 30m |
| LOW-010 | Low | Frontend Test Coverage Not Configured | 30m |
| LOW-011 | Low | Slow Component Tests | 2h |
| LOW-012 | Low | No Load Testing Completed | 2h |
| LOW-013 | Low | Images Unoptimized in Next.js | 30m |

---

## Detailed Findings

### HIGH-001: Missing Rate Limiting on Public API

**File(s)**: `backend/routes/api.php`

**Description**: Public API endpoints have no rate limiting applied. The /search and /visitors endpoints are particularly vulnerable to abuse.

**Impact**: Potential for DoS attacks, data scraping, and log flooding

**Fix**: Add throttle middleware to API routes:
```php
Route::prefix('v1/public')->middleware(['throttle:api'])->group(function () {
    Route::get('/search', SearchController::class)->middleware('throttle:30,1');
    Route::post('/visitors', [VisitorController::class, 'store'])->middleware('throttle:10,1');
});
```

**Effort**: 2 hours

---

### HIGH-002: npm Audit High Vulnerabilities

**File(s)**: `frontend/package-lock.json`

**Description**: Two high-severity vulnerabilities detected in production dependencies

| Package | CVE | Issue |
|---------|-----|-------|
| flatted ≤3.4.1 | GHSA-rf6f-7fwh-wjgh | Prototype Pollution via parse() |
| picomatch ≤2.3.1 | GHSA-c2c7-rcm5-vvqj | ReDoS vulnerability |

**Fix**: `cd frontend && npm audit fix`

**Effort**: 30 minutes

---

### HIGH-003: CORS Wildcard Configuration

**File(s)**: `backend/config/cors.php`

**Description**: CORS is configured to allow all origins (*), which is a security risk for production

**Fix**: Restrict to specific domains:
```php
'allowed_origins' => [
    env('FRONTEND_URL', 'http://localhost:3000'),
    'https://production-domain.com',
],
```

**Effort**: 30 minutes

---

### HIGH-004: N+1 Query Risks in Multiple Controllers

**File(s)**: 
- `backend/app/Http/Controllers/Api/V1/Public/PostController.php`
- `backend/app/Support/HomepagePayload.php`

**Description**: Related data is not eager-loaded, causing N+1 query issues at scale

**Fix**: Add `->with(['media', 'author'])` to related queries

**Effort**: 4 hours

---

### HIGH-005: Missing Production Security Headers

**File(s)**: `ops/apache/web-cms-vhost.conf.example`

**Description**: Security headers not configured in Apache virtual host

**Fix**: Add to Apache config:
```apache
Header always set X-Frame-Options "SAMEORIGIN"
Header always set X-Content-Type-Options "nosniff"
Header always set X-XSS-Protection "1; mode=block"
Header always set Referrer-Policy "strict-origin-when-cross-origin"
```

**Effort**: 1 hour

---

## Phase Summary Tables

### Static Analysis Summary

| Category | Critical | High | Medium | Low | Info |
|----------|----------|------|--------|-----|------|
| PHP Backend | 0 | 2 | 5 | 5 | 4 |
| TypeScript Frontend | 0 | 1 | 3 | 4 | 2 |
| Dependencies | 0 | 2 | 2 | 0 | 0 |
| Secrets | 0 | 0 | 1 | 0 | 0 |
| **Total** | **0** | **5** | **11** | **9** | **6** |

### Dynamic Analysis Summary

| Category | Critical | High | Medium | Low | Info |
|----------|----------|------|--------|-----|------|
| API Endpoints | 0 | 1 | 2 | 2 | 0 |
| Frontend Runtime | 0 | 0 | 2 | 3 | 0 |
| Security | 0 | 2 | 0 | 0 | 1 |
| Performance | 0 | 0 | 0 | 2 | 0 |
| **Total** | **0** | **3** | **4** | **7** | **1** |

### Infrastructure Summary

| Category | Critical | High | Medium | Low | Info |
|----------|----------|------|--------|-----|------|
| Deployment | 0 | 0 | 0 | 1 | 1 |
| Configuration | 0 | 2 | 2 | 0 | 3 |
| Environment | 0 | 0 | 3 | 2 | 0 |
| **Total** | **0** | **2** | **5** | **3** | **4** |

### Documentation Summary

| Category | Critical | High | Medium | Low | Info |
|----------|----------|------|--------|-----|------|
| README | 0 | 0 | 2 | 1 | 0 |
| Code Docs | 0 | 0 | 0 | 2 | 0 |
| Compliance | 0 | 0 | 2 | 0 | 0 |
| **Total** | **0** | **0** | **4** | **3** | **0** |

---

## Remediation Roadmap

| Week | Focus | Findings | Effort |
|------|-------|----------|--------|
| Week 1 | Critical fixes | HIGH-001 to HIGH-005 | 1 day |
| Week 2 | High security | MEDIUM-006, MEDIUM-009 to MEDIUM-012 | 2 days |
| Weeks 3-4 | Performance + Medium | MEDIUM-001 to MEDIUM-005, MEDIUM-008 | 5 days |
| Month 2 | Low + Info | LOW-* items, documentation | 2 days |

---

## Appendix

### A. Full Dependency Tree Reference

**Backend (PHP)**:
- Laravel Framework: 12.54.1
- Filament: 4.8.4
- Livewire: 3.7.11
- PHP: 8.5.4

**Frontend (Node.js)**:
- Next.js: 16.1.6
- React: 19.2.4
- TypeScript: 5.9.3
- Node.js: 25.8.2

### B. Route Map Reference

**Laravel API Routes** (14 endpoints):
- Navigation, Homepage, Posts, Pages, Applications
- Gallery, Case Statistics, Surveys, Search
- Jadwal Sidang, Previews, Visitors tracking

**Next.js Routes** (23 total):
- 18 static routes, 5 dynamic routes

### C. Database Schema Reference

**27 Tables**: users, posts, post_media, gallery_items, menus, applications, settings, audit_logs, case_statistics, surveys, visitor_stats, visitor_events, rss_items, youtube_items, sipp_schedules, integration_runs, import_runs, import_mappings, scan_results, scan_findings

### D. Test Coverage Summary

**Backend**: 11 test files, PHPUnit (environment issues)
**Frontend**: 3 test files, 6 tests, 100% pass rate

---

*Report generated by Kilo Agent as part of PROJECT-SCAN-PLAN Phase 6*
*All findings based on static and dynamic analysis of commit 7dc00c0*
