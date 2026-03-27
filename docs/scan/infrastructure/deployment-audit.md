# Infrastructure Review Findings

**Generated**: 2026-03-27
**Phase**: 4 — Configuration & Infrastructure Review

---

## Deployment Configuration

### Apache vhost: PASS (with notes)

**File**: `ops/apache/web-cms-vhost.conf.example`

| Check | Status | Notes |
|-------|--------|-------|
| HTTP → HTTPS redirect | PASS | `RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]` |
| SSL configured | PASS | Let's Encrypt paths |
| Proxy to Next.js | PASS | `ProxyPass / http://127.0.0.1:3000/` |
| Backend routes excluded from proxy | PASS | `/admin`, `/api`, `/build`, etc. excluded |
| X-Forwarded-Proto header | PASS | Set to `https` |
| ProxyTimeout | PASS | 300s set |
| Security headers | **MISSING** | No `Header set X-Content-Type-Options`, `X-Frame-Options`, `Strict-Transport-Security`, `Content-Security-Policy`, `Referrer-Policy` |
| PHP-FPM socket | NOTE | Uses `php8.3-fpm.sock` but project requires PHP 8.2+ and runs 8.5 locally |

**Severity**: Medium — Missing security headers. HSTS, X-Content-Type-Options, X-Frame-Options should be added.

### Deploy Scripts: PASS

| Script | Status | Notes |
|--------|--------|-------|
| `deploy-backend.sh` | PASS | Runs migrations, cache clear, queue restart, maintenance mode |
| `deploy-frontend.sh` | PASS | `npm ci`, build, copy standalone assets, restart service |
| `smoke-check.sh` | PASS (partial) | Only checks 5 endpoints out of 14 API routes. Missing: posts, search, gallery, visitors, case-statistics, surveys, applications |

### Supervisor Config: PASS

**File**: `ops/supervisor/backend-queue.conf.example`

| Check | Status |
|-------|--------|
| User isolation | PASS — `www-data` |
| Auto-restart | PASS |
| Log rotation | PASS — 20MB, 10 backups |
| Max runtime | PASS — `--max-time=3600` |

### systemd Service: PASS

**File**: `ops/systemd/web-cms-frontend.service.example`
Standard Next.js standalone service config.

### Cron Scheduler: PASS

**File**: `ops/cron/web-cms-scheduler.cron.example`
Runs `schedule:run` every minute as `www-data`.

---

## Environment & Secrets

### .env.example Completeness

| Issue | Severity |
|-------|----------|
| `.env.example` has most vars documented | PASS |
| Comments explain SQLite vs MySQL config | PASS |
| `APP_KEY` is blank in `.env.example` (must be generated) | PASS |
| Missing: no `JWT_SECRET` entry despite `ConfigurationValidator.php` checking for it | Low |
| Missing: no `FRONTEND_APP_URL` entry (legacy alias mentioned in comment) | Low |
| Local `.env` has real `APP_KEY` committed | **N/A** — `.env` is gitignored |

### Next.js Config

**File**: `frontend/next.config.ts`

| Check | Status | Notes |
|-------|--------|-------|
| `output: "standalone"` | PASS | Required for production deployment |
| `poweredByHeader: false` | PASS | Hides X-Powered-By header |
| `images.unoptimized: true` | NOTE | Image optimization disabled — uses `<img>` tags directly |
| Security headers | **MISSING** | No `headers()` config for CSP, HSTS, etc. |
| `images.formats` | PASS | AVIF and WebP enabled |

---

## Server Security

| Check | Status | Notes |
|-------|--------|-------|
| PHP version | PASS | 8.5.4 (exceeds 8.2+ requirement) |
| Node version | PASS | 25.8.2 |
| File permissions | NOT CHECKED | `backend/storage/` and `bootstrap/cache/` not verified |
| Debug mode in production | NOTED | `.env.example` has `APP_DEBUG=true` — must be `false` in production |
| Error pages | NOT CHECKED | Custom error pages not verified |

---

## Findings Summary

### MEDIUM-011: Missing Security Headers in Apache Config

**File**: `ops/apache/web-cms-vhost.conf.example`
**Description**: No security headers configured in the Apache vhost. Missing: `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options`, `Content-Security-Policy`, `Referrer-Policy`, `Permissions-Policy`.
**Fix**: Add security headers block inside the `<VirtualHost *:443>` section.

### MEDIUM-012: Incomplete Smoke Check Coverage

**File**: `ops/scripts/smoke-check.sh`
**Description**: Smoke check only tests 5 endpoints (homepage, admin login, navigation, homepage API, jadwal-sidang). Missing coverage for: posts, pages, search, gallery, visitors POST, case-statistics, surveys, applications, preview endpoints.
**Fix**: Extend smoke check to cover all 14 API routes.

### LOW-005: PHP Version Mismatch in Apache Config

**File**: `ops/apache/web-cms-vhost.conf.example:53`
**Description**: Vhost references `php8.3-fpm.sock` but the project runs PHP 8.5 locally and requires 8.2+.
**Fix**: Update to match actual production PHP version.

### LOW-006: `.env.example` Has APP_DEBUG=true

**File**: `backend/.env.example:4`
**Description**: Default is `APP_DEBUG=true`. While this is local-dev default, it's easy to forget to change in production.
**Fix**: Add prominent comment: `# MUST be false in production`.
