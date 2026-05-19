# Web CMS Pre-Production Security & Bug Audit Plan

## Objective
Comprehensive security vulnerability and bug discovery for PN Tanah Grogot Headless CMS before production deployment.

## Scope
All layers: Backend (Laravel 12), Frontend (Next.js 16), Database (MySQL), Infrastructure (Apache/VPS), Integrations (SIPP/RSS/YouTube).

---

## Phase 1: Baseline Health Check
- [x] Confirm repo: `/Users/macbook/Developer/php/web-cms`
- [ ] `composer audit` — dependency vulnerabilities
- [ ] `./vendor/bin/pint --test` — code style
- [ ] `./vendor/bin/phpstan analyse` — static analysis
- [ ] `php artisan route:cache` — route conflicts
- [ ] `php artisan config:cache` — config issues
- [ ] `php artisan test` — test suite health
- [ ] `bun run lint` — frontend lint
- [ ] `bun run test` — frontend test suite
- [ ] `bun run build` — frontend build

## Phase 2: Security Audit (CRITICAL)

### 2A: Authentication & Authorization
- [ ] Sanctum config review (stateful, expiration, CORS)
- [ ] Admin role middleware check (admin_it vs staff_humas enforcement)
- [ ] `api.signature` middleware — is it enforced or bypassed?
- [ ] Public routes — any accidental data leaks?
- [ ] Password policy (min length, complexity)
- [ ] Token storage (localStorage) — XSS risk assessment
- [ ] Rate limiting on login endpoint
- [ ] Audit log integrity (can admins delete logs?)

### 2B: API Security
- [ ] Mass assignment protection (`$fillable` vs `$guarded`)
- [ ] SQL injection via raw queries
- [ ] File upload validation (type, size, path traversal)
- [ ] Media file access control (can anyone read uploaded files?)
- [ ] IDOR (Insecure Direct Object Reference) — can user A access user B's data?
- [ ] CORS header configuration
- [ ] Security headers (X-Frame-Options, CSP, HSTS)
- [ ] CSRF protection for stateful routes

### 2C: Input Validation & XSS
- [ ] XSS via post content (TipTap output sanitization)
- [ ] XSS via search input
- [ ] XSS via visitor tracking payload
- [ ] HTML Purifier config (is it actually used?)
- [ ] URL injection in menu builder (javascript: links)
- [ ] SVG upload XSS

### 2D: Infrastructure Security
- [ ] .env exposure risk (.gitignore covers .env?)
- [ ] Debug mode in production
- [ ] APP_KEY presence
- [ ] Session/cookie config (secure, httpOnly, sameSite)
- [ ] Database password strength
- [ ] SSH/Server access controls

## Phase 3: Backend Code Audit

### 3A: Route & Controller Analysis
- [ ] All admin routes have proper middleware
- [ ] Controller authorization (policies vs middleware)
- [ ] Error handling (try/catch, proper status codes)
- [ ] N+1 query detection
- [ ] Rate limiting on heavy endpoints

### 3B: Model & Database
- [ ] Migration correctness
- [ ] Index presence on queried columns
- [ ] Foreign key constraints
- [ ] Enum values consistency
- [ ] Soft delete handling in queries

### 3C: Integration Code
- [ ] SIPP scraper error handling (network failure, DOM change)
- [ ] RSS parser error handling (malformed XML)
- [ ] YouTube API error handling (quota exceeded, API key invalid)
- [ ] IntegrationRun logging completeness

## Phase 4: Frontend Security Audit

### 4A: Auth & State
- [ ] Token handling in `cms-client.ts`
- [ ] AuthContext token persistence/recovery
- [ ] Protected route middleware
- [ ] Token refresh/renewal mechanism

### 4B: Content Rendering
- [ ] dangerouslySetInnerHTML usage
- [ ] TipTap HTML output sanitization
- [ ] Sanitize-html / DOMPurify config
- [ ] External link target="_blank" without rel="noopener"

### 4C: API Client
- [ ] API signature handling (required by public routes)
- [ ] Error handling (network failures, 401, 403, 500)
- [ ] CSRF token for stateful requests
- [ ] Sensitive data in client-side storage

## Phase 5: Infrastructure & Ops

### 5A: Deployment Config
- [ ] Apache virtual host config
- [ ] SSL certificate setup
- [ ] PM2/systemd service for Next.js
- [ ] PHP-FPM pool config

### 5B: Backup & Recovery
- [ ] Cron job for DB backup present and tested
- [ ] Backup retention policy
- [ ] Media file backup strategy
- [ ] Restore procedure documented and tested

### 5C: Monitoring & Logging
- [ ] Error logging (Laravel log + Sentry?)
- [ ] Access logs
- [ ] Audit logs retained and accessible
- [ ] Health check endpoint

## Phase 6: Fix & Verify
- [ ] Classify findings by severity (CRITICAL / HIGH / MEDIUM / LOW)
- [ ] Fix all CRITICAL and HIGH before deployment
- [ ] Regression test after each fix
- [ ] Re-run full test suite after all fixes
- [ ] Final `composer audit` + `bun audit`

---

## Audit Rules
1. NO fixes during Phase 1-5 (discovery only)
2. Document every finding with: file, line, severity, description, reproduction steps
3. Use `delegate_task` for parallel investigation
4. Report findings before Phase 6 (fixing)
