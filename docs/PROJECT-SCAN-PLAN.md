# Project Scan Plan — PN Tanah Grogot Web CMS

**Project**: Headless CMS (Laravel 12 + Filament 4 / Next.js 16 + React 19)
**Scope**: Full codebase audit — backend, frontend, ops, configs, docs
**Estimated Duration**: 5 days (single engineer) or 3 days (2 engineers)
**Branch**: Execute all work on `chore/full-project-scan`

---

## Phase 1 — Discovery (Day 1, Morning)

**Goal**: Map the entire project surface area — every directory, dependency, entry point, and integration.

### 1.1 Directory & File Inventory

| Task | Tool / Command | Deliverable |
|------|----------------|-------------|
| Full directory tree (backend) | `tree backend -L 3 -I 'vendor\|node_modules\|storage'` | `docs/scan/discovery/backend-tree.md` |
| Full directory tree (frontend) | `tree frontend -L 3 -I 'node_modules\|.next'` | `docs/scan/discovery/frontend-tree.md` |
| Full directory tree (ops) | `tree ops -L 2` | `docs/scan/discovery/ops-tree.md` |
| Count files by type | `find backend -type f \| sed 's/.*\.//' \| sort \| uniq -c \| sort -rn` | File-type breakdown |
| List hidden configs | `ls -la` at root, backend, frontend | Hidden config inventory |

### 1.2 Dependency Audit

| Task | Tool / Command | Deliverable |
|------|----------------|-------------|
| PHP dependencies | `cd backend && composer show --tree` | `docs/scan/discovery/php-deps.md` |
| PHP outdated check | `cd backend && composer outdated --direct --minor-only` | Outdated PHP packages list |
| Node dependencies (frontend) | `cd frontend && bun pm ls --depth=0` | `docs/scan/discovery/node-deps.md` |
| Node outdated check | `cd frontend && bun outdated` | Outdated Bun packages list |
| License audit (PHP) | `cd backend && composer licenses` | License summary |
| License audit (Node) | `cd frontend && bunx license-checker --summary` | License summary |

### 1.3 Entry Points & Routing

| Task | Tool / Command | Deliverable |
|------|----------------|-------------|
| Laravel route list | `cd backend && php artisan route:list` | Complete route map |
| Next.js route discovery | Manual scan of `frontend/src/app/` directory | App Router route map |
| API endpoint catalog | Parse `backend/routes/api.php` | `docs/scan/discovery/api-endpoints.md` |
| Artisan commands | `cd backend && php artisan list` | Command inventory |

### 1.4 Database Schema Snapshot

| Task | Tool / Command | Deliverable |
|------|----------------|-------------|
| Migration inventory | `ls backend/database/migrations/` | Migration list (20 files) |
| Model relationship map | Parse all `backend/app/Models/*.php` for relations | ER diagram (Mermaid) |
| MySQL schema dump | MySQL MCP: `SHOW TABLES` + `DESCRIBE` each table | Schema documentation |

### 1.5 Configuration Inventory

| Task | Tool / Command | Deliverable |
|------|----------------|-------------|
| Backend env vars | Diff `backend/.env.example` vs actual | Env var matrix |
| Frontend env vars | Diff `frontend/.env.example` vs actual | Env var matrix |
| Git config | `git remote -v`, `git branch -a`, `.gitignore` audit | Git hygiene report |
| Agent/tool configs | Read `.kilo/`, `.kilocode/`, `.serena/`, `.kiro/`, `.sisyphus/` | Tooling inventory |

**Phase 1 Deliverables**: `docs/scan/discovery/` folder with dependency maps, route catalogs, schema docs, env matrices.

---

## Phase 2 — Static Analysis (Day 1 Afternoon – Day 2)

**Goal**: Find bugs, vulnerabilities, code smells, dead code, hardcoded secrets, and style violations.

### 2.1 Backend PHP/Laravel

| Check | Tool / Command | What It Catches |
|-------|----------------|-----------------|
| Code style | `cd backend && ./vendor/bin/pint --test` | PSR-12 violations |
| Static analysis | `cd backend && ./vendor/bin/phpstan analyse --level=6 app/` | Type errors, dead code, undefined vars |
| Security scan | `cd backend && composer require --dev enlightn/security-checker && php artisan security:check` | Known CVEs in deps |
| N+1 query detection | Manual review of all controllers + resources for missing `with()` | N+1 queries |
| Hardcoded secrets | `rg -i 'password\|secret\|api_key\|token' backend/app/ backend/config/ --ignore-case` | Leaked credentials |
| SQL injection review | Manual review of all raw queries, `DB::raw()`, `whereRaw()` | Injection vectors |
| Mass assignment audit | Review `$fillable` / `$guarded` on all models | Unprotected models |
| Middleware coverage | Verify all API routes have rate limiting, CORS, auth where needed | Missing middleware |
| Validation coverage | Verify all controllers use Form Request or explicit validation | Unvalidated input |
| Dead code detection | `rg` for unused classes, methods, unreachable paths | Dead code |
| Unused migrations | Verify all migrations are applied and needed | Orphaned migrations |
| Filament resource audit | Review all Filament resources for proper authorization policies | Unauthorized CRUD |

#### Automated PHP tools to install (dev dependencies):
```bash
cd backend
composer require --dev phpstan/phpstan phpstan/extension-laravel nunomaduro/larastan
```

#### Key files to review manually:
- `backend/app/Support/Integrations/*.php` — external API calls, error handling
- `backend/app/Filament/Resources/*/Pages/*.php` — authorization checks
- `backend/app/Http/Controllers/Api/V1/Public/*.php` — input validation, rate limiting
- `backend/app/Console/Commands/*.php` — injection risks, error handling
- `backend/routes/api.php` — middleware chain completeness

### 2.2 Frontend TypeScript/React/Next.js

| Check | Tool / Command | What It Catches |
|-------|----------------|-----------------|
| Lint | `cd frontend && bun run lint` | ESLint violations |
| TypeScript typecheck | `cd frontend && bunx tsc --noEmit` | Type errors |
| Dependency vulnerability | `cd frontend && bun audit` | Known CVEs |
| Hardcoded secrets | `rg -i 'password\|secret\|api_key\|token\|NEXT_PUBLIC_' frontend/src/` | Leaked credentials |
| Bundle analysis | `cd frontend && ANALYZE=true bun run build` | Oversized bundles |
| Dead code / unused exports | `bunx unimported` or manual grep | Unused code |
| `any` type usage | `rg ': any' frontend/src/` | Type safety gaps |
| Console.log remnants | `rg 'console\.log' frontend/src/` | Debug leftovers |
| Image optimization | Check all `<img>` vs `<Image>` usage | Unoptimized images |
| Error boundary coverage | Verify error boundaries exist for all route groups | Missing error handling |
| API client review | Manual review of `frontend/src/lib/cms-client.ts` | Missing error handling, no timeouts |
| Server vs Client component audit | Verify `'use client'` only used when needed | Unnecessary client components |

### 2.3 Cross-Cutting Static Checks

| Check | Method | What It Catches |
|-------|--------|-----------------|
| Secret scanning | `rg -i '(AKIA\|sk-\|ghp_\|xox[bp]-\|-----BEGIN)' .` | Hardcoded secrets/keys |
| Large file detection | `find . -size +1M -not -path '*/node_modules/*' -not -path '*/.git/*'` | Committed large files |
| .env exposure | Verify `.env` is in `.gitignore` and not tracked | Leaked env files |
| Sensitive data in logs | `rg 'password\|credit_card\|ssn' backend/storage/logs/` | PII in logs |
| TODO/FIXME/HACK inventory | `rg 'TODO\|FIXME\|HACK\|XXX' backend/app/ frontend/src/` | Technical debt markers |

**Phase 2 Deliverables**: `docs/scan/static-analysis/` folder with categorized findings (PHP, TS, secrets, dead code).

---

## Phase 3 — Dynamic Analysis (Day 3)

**Goal**: Test running components for runtime errors, performance bottlenecks, security exploits, and integration failures.

### 3.1 Backend Runtime Testing

| Check | Tool / Command | What It Catches |
|-------|----------------|-----------------|
| Run full test suite | `cd backend && php artisan test` | Failing tests |
| Run with coverage | `cd backend && php artisan test --coverage --min=80` | Coverage gaps |
| Test each API endpoint | Use `curl` or Postman collection against all 13 API routes | 500 errors, missing data |
| Rate limiting test | Hammer `POST /v1/public/visitors` with 100+ requests | Rate limit bypass |
| SQL injection test | Pass `' OR 1=1 --` to search, slug params | Injection vulnerability |
| XSS test | Pass `<script>alert(1)</script>` to all string inputs | XSS vulnerability |
| CORS test | `curl -H "Origin: http://evil.com" -I <api-url>` | CORS misconfiguration |
| Large payload test | Send 10MB+ POST body to visitor endpoint | DoS vulnerability |
| Concurrent request test | `ab -n 1000 -c 50 <api-url>` (Apache Bench) | Race conditions, deadlocks |
| Queue worker test | Trigger RSS/YouTube/SIPP sync commands, verify queue processing | Queue failures |
| Backup command test | `php artisan database:backup` | Backup failures |

#### API Endpoint Test Matrix:

| Endpoint | Method | Test Inputs | Expected Status |
|----------|--------|-------------|-----------------|
| `/v1/public/navigation` | GET | — | 200 |
| `/v1/public/homepage` | GET | — | 200 |
| `/v1/public/posts` | GET | `?page=1&per_page=10` | 200 |
| `/v1/public/posts/{slug}` | GET | valid slug, invalid slug | 200 / 404 |
| `/v1/public/pages/{slug}` | GET | valid slug, invalid slug | 200 / 404 |
| `/v1/public/applications` | GET | — | 200 |
| `/v1/public/gallery` | GET | — | 200 |
| `/v1/public/case-statistics` | GET | — | 200 |
| `/v1/public/surveys/latest` | GET | — | 200 |
| `/v1/public/search` | GET | `?q=test`, empty `?q=` | 200 / 422 |
| `/v1/public/jadwal-sidang` | GET | — | 200 |
| `/v1/public/visitors` | POST | valid payload, empty, malformed | 201 / 422 |
| `/v1/public/previews/posts/{id}` | GET | valid/invalid id | 200 / 404 |

### 3.2 Frontend Runtime Testing

| Check | Tool / Command | What It Catches |
|-------|----------------|-----------------|
| Run unit tests | `cd frontend && bun run test` | Failing tests |
| Build check | `cd frontend && bun run build` | Build errors |
| Dev server startup | `cd frontend && bun run dev` then visit all routes | Runtime crashes |
| Lighthouse audit | Chrome DevTools or `bunx lighthouse http://localhost:3000 --output=json` | Performance/SEO/a11y scores |
| Core Web Vitals | Lighthouse report — LCP, FID, CLS | Performance bottlenecks |
| Console error check | Playwright: navigate all routes, collect console errors | JS errors |
| Network error check | Playwright: navigate all routes, collect failed requests | Broken API calls |
| 404 page check | Visit invalid routes | Proper 404 handling |
| Mobile responsiveness | Playwright: screenshot at 375px, 768px, 1280px | Layout breaks |
| Accessibility scan | `bunx axe-core` or Playwright a11y snapshot | ARIA violations, contrast issues |
| Keyboard navigation | Manual tab through all interactive elements | Focus traps, missing focus |

### 3.3 Integration Testing

| Check | Method | What It Catches |
|-------|--------|-----------------|
| Frontend → Backend API | Playwright: load each page, verify data renders | API connection failures |
| RSS sync end-to-end | Trigger `php artisan sync:rss-feeds`, verify data in DB + API | Sync failures |
| YouTube sync end-to-end | Trigger `php artisan sync:youtube-items`, verify data | Sync failures |
| SIPP sync end-to-end | Trigger `php artisan sync:sipp-schedules`, verify data | Sync failures |
| WordPress import | Run `php artisan wordpress:import` with test data | Import failures |
| Visitor tracking | POST via frontend, verify rollup stats | Tracking pipeline |
| Preview system | Generate preview links, verify token auth works | Auth bypass, broken previews |

### 3.4 Security Dynamic Testing

| Check | Tool / Method | What It Catches |
|-------|---------------|-----------------|
| OWASP ZAP scan | `docker run -t owasp/zap2docker-stable zap-baseline.py -t http://localhost:8000` | Common web vulnerabilities |
| Filament admin auth | Try accessing `/admin` without auth, with wrong NIP | Auth bypass |
| API rate limiting | `ab -n 200 -c 20 http://localhost:8000/api/v1/public/posts` | Missing rate limits |
| CORS preflight | `curl -X OPTIONS -H "Origin: http://evil.com" -H "Access-Control-Request-Method: GET" <url>` | CORS misconfiguration |
| Session fixation | Check session ID rotation on login | Session vulnerabilities |
| File upload (if any) | Upload malicious file types | File upload bypass |

**Phase 3 Deliverables**: `docs/scan/dynamic-analysis/` folder with runtime findings, Lighthouse reports, test results.

---

## Phase 4 — Configuration & Infrastructure Review (Day 4, Morning)

**Goal**: Audit build scripts, CI/CD, deployment configs, environment variables, and cloud resources.

### 4.1 Build & CI/CD

| Check | Files to Review | What to Verify |
|-------|-----------------|----------------|
| Git workflows | `.github/workflows/` (if exists), branch protection rules | CI pipeline exists and is correct |
| Backend build script | `backend/composer.json` scripts section | Build steps are correct |
| Frontend build script | `frontend/package.json` scripts section | Build steps are correct |
| Vite config | `backend/vite.config.js` | No dev-only plugins in prod |
| Next.js config | `frontend/next.config.ts` | Security headers, image config, output mode |
| PHPUnit config | `backend/phpunit.xml` | Test isolation, DB config |
| Vitest config | `frontend/vitest.config.ts` | Coverage thresholds |
| ESLint config | `frontend/eslint.config.mjs` | Security rules enabled |

### 4.2 Deployment Configuration

| Check | Files to Review | What to Verify |
|-------|-----------------|----------------|
| Apache vhost | `ops/apache/web-cms-vhost.conf.example` | HTTPS redirect, security headers, proxy config |
| Backend deploy script | `ops/scripts/deploy-backend.sh` | Migrations run, cache cleared, permissions set |
| Frontend deploy script | `ops/scripts/deploy-frontend.sh` | Clean build, standalone mode, health check |
| Smoke check script | `ops/scripts/smoke-check.sh` | All critical endpoints covered |
| Supervisor config | `ops/supervisor/backend-queue.conf.example` | Queue worker health, restart policy |
| systemd service | `ops/systemd/web-cms-frontend.service.example` | User isolation, restart policy, logging |
| Cron scheduler | `ops/cron/web-cms-scheduler.cron.example` | All scheduled commands listed |
| Backup/restore | `ops/BACKUP-RESTORE.md` | Procedures are complete and tested |

### 4.3 Environment & Secrets

| Check | Method | What to Verify |
|-------|--------|----------------|
| `.env.example` completeness | Diff against actual `.env` usage in code | All vars documented |
| Production env vars | Review `ops/ENVIRONMENT.md` | No dev values in prod template |
| Secret storage | Verify no secrets in git history | `git log -p --all -S 'APP_KEY'` |
| Laravel app key | Verify `APP_KEY` is unique per environment | Key reuse |
| Database credentials | Verify production uses strong passwords | Weak credentials |
| API keys | Verify integration API keys are env vars, not hardcoded | Hardcoded keys |
| CORS origins | Verify `config/cors.php` restricts to known origins | Wildcard CORS |

### 4.4 Server Security

| Check | Method | What to Verify |
|-------|--------|----------------|
| PHP version | `php -v` | PHP 8.2+ (matches composer.json) |
| Laravel version | `cd backend && php artisan --version` | Laravel 12 |
| Node version | `node -v` | Matches `.nvmrc` or package.json engines |
| File permissions | `ls -la backend/storage/ backend/bootstrap/cache/` | Writable by web server only |
| Debug mode | Verify `APP_DEBUG=false` in production | Debug in prod |
| Error pages | Verify custom error pages, no stack traces in prod | Stack trace leaks |

**Phase 4 Deliverables**: `docs/scan/infrastructure/` folder with deployment audit, config gaps, security recommendations.

---

## Phase 5 — Documentation & Compliance Check (Day 4, Afternoon)

**Goal**: Verify documentation accuracy, API docs, changelogs, license headers, and regulatory compliance.

### 5.1 Documentation Accuracy

| Check | Method | What to Verify |
|-------|--------|----------------|
| README.md accuracy | Read `README.md`, verify setup steps work | Stale instructions |
| Backend README | Read `backend/README.md` | Completeness |
| PRD accuracy | Read `prd.md`, verify features match implementation | Feature drift |
| Public pages plan | Read `public-pages-plan.md`, verify all 17 pages exist | Missing pages |
| Ops docs accuracy | Read `ops/DEPLOYMENT.md`, `ops/ENVIRONMENT.md` | Stale deployment steps |
| API documentation | Verify API endpoint docs exist and match routes | Undocumented endpoints |
| Changelog | Check for CHANGELOG.md or equivalent | Missing changelog |

### 5.2 Code Documentation

| Check | Method | What to Verify |
|-------|--------|----------------|
| PHPDoc on public methods | Scan all public methods in services/controllers | Missing docblocks |
| TypeScript JSDoc | Scan exported functions/components | Missing type docs |
| Migration comments | Review migration files for clear descriptions | Undocumented migrations |
| Config comments | Review config files for inline documentation | Undocumented config options |
| Agent documentation | Verify `AGENTS.md` is current | Stale agent instructions |

### 5.3 Compliance & Legal

| Check | Method | What to Verify |
|-------|--------|----------------|
| License file | Check for LICENSE file | Missing license |
| Third-party licenses | `cd backend && composer licenses` + `cd frontend && bunx license-checker` | Incompatible licenses |
| Privacy policy | Check if privacy policy page exists (gov site requirement) | Missing privacy policy |
| Data retention | Verify visitor data retention policy in code | No data cleanup |
| Indonesian gov compliance | Verify SIPP integration meets court requirements | Missing compliance features |
| Accessibility compliance | WCAG 2.1 AA check via Lighthouse | Accessibility gaps |
| SEO basics | Check meta tags, sitemap, robots.txt | Missing SEO |

### 5.4 Design Document Alignment

| Check | Method | What to Verify |
|-------|--------|----------------|
| CMS design PDF | Read `desain-cms.pdf`, compare to implemented UI | Design drift |
| AGENTS.md currency | Verify build/test commands in AGENTS.md still work | Stale commands |
| Sisyphus plans | Review `.sisyphus/plans/` against completed work | Incomplete plans |

**Phase 5 Deliverables**: `docs/scan/documentation/` folder with doc gaps, compliance issues, stale docs list.

---

## Phase 6 — Reporting (Day 5)

**Goal**: Consolidate all findings into a prioritized, actionable report.

### 6.1 Severity Classification

| Severity | Definition | Examples | SLA |
|----------|-----------|----------|-----|
| **Critical** | Active exploitation possible, data loss likely | SQL injection, hardcoded secrets, auth bypass, exposed .env | Fix within 24h |
| **High** | Exploitation possible with moderate effort, significant impact | XSS, missing rate limiting, no HTTPS redirect, N+1 queries at scale | Fix within 1 week |
| **Medium** | Code quality issue affecting maintainability, minor security gap | Missing validation, dead code, outdated deps (non-CVE), missing tests | Fix within 1 month |
| **Low** | Style issue, minor improvement, documentation gap | PSR-12 violations, missing docblocks, console.log remnants | Fix within 1 quarter |
| **Info** | Observation, best practice suggestion, future consideration | Optimization opportunity, architecture suggestion | Backlog |

### 6.2 Report Structure

```markdown
# Project Scan Report — PN Tanah Grogot Web CMS
**Date**: YYYY-MM-DD
**Scanner**: [Name/Agent]
**Branch**: chore/full-project-scan
**Commit**: [hash]

## Executive Summary
- Total findings: N
- Critical: N | High: N | Medium: N | Low: N | Info: N
- Estimated remediation effort: N days
- Top 3 risks: [list]

## Findings

### CRITICAL-001: [Title]
- **File(s)**: `path/to/file.php:42`
- **Description**: [What the issue is]
- **Impact**: [What could happen]
- **Evidence**: [Code snippet or screenshot]
- **Fix**: [Specific remediation steps]
- **Effort**: [hours/days]

### HIGH-001: [Title]
...

## Phase Summary Tables

### Static Analysis Summary
| Category | Critical | High | Medium | Low | Info |
|----------|----------|------|--------|-----|------|
| PHP Backend | | | | | |
| TypeScript Frontend | | | | | |
| Dependencies | | | | | |
| Secrets | | | | | |

### Dynamic Analysis Summary
| Category | Critical | High | Medium | Low | Info |
|----------|----------|------|--------|-----|------|
| API Endpoints | | | | | |
| Frontend Runtime | | | | | |
| Security | | | | | |
| Performance | | | | | |

### Infrastructure Summary
| Category | Critical | High | Medium | Low | Info |
|----------|----------|------|--------|-----|------|
| Deployment | | | | | |
| Configuration | | | | | |
| Environment | | | | | |

## Remediation Roadmap
| Week | Focus | Findings | Effort |
|------|-------|----------|--------|
| Week 1 | Critical fixes | CRITICAL-001, CRITICAL-002 | 2 days |
| Week 2 | High security | HIGH-001, HIGH-002, HIGH-003 | 3 days |
| Week 3-4 | Performance + Medium | MEDIUM-* items | 5 days |
| Month 2 | Low + Info | LOW-*, INFO-* items | 3 days |

## Appendix
- Full dependency tree
- Route map
- Database schema
- Test coverage report
- Lighthouse scores
```

### 6.3 Automation Strategy

| Automation | Implementation | Benefit |
|-----------|----------------|---------|
| Pre-commit hooks | Install `husky` + `lint-staged` in frontend, Pint in backend | Catch issues before commit |
| CI pipeline | GitHub Actions: lint → typecheck → test → build → security scan | Continuous quality gate |
| Dependabot | Enable for both `backend/` and `frontend/` | Automated dep updates |
| Secret scanning | GitHub secret scanning or `gitleaks` pre-commit hook | Prevent secret leaks |
| Weekly Lighthouse | GitHub Actions schedule: run Lighthouse on staging | Performance regression detection |
| PHPStan in CI | Add `phpstan` to CI pipeline at level 6 | Type safety enforcement |

#### Recommended CI Pipeline (`.github/workflows/ci.yml`):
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
      - run: cd frontend && bun install --frozen-lockfile
      - run: cd frontend && bun run lint
      - run: cd frontend && bunx tsc --noEmit
      - run: cd frontend && bun run test
      - run: cd frontend && bun run build
```

---

## Timeline Summary

| Day | Phase | Duration | Key Activities |
|-----|-------|----------|----------------|
| Day 1 AM | Discovery | 4h | Directory mapping, dependency audit, route catalog, schema snapshot |
| Day 1 PM | Static Analysis (start) | 4h | PHP lint, PHPStan, secret scan, N+1 review |
| Day 2 | Static Analysis (finish) | 8h | Frontend lint, typecheck, dead code, security review, code smells |
| Day 3 | Dynamic Analysis | 8h | API testing, Lighthouse, integration tests, security testing |
| Day 4 AM | Infrastructure Review | 4h | Deployment configs, env audit, server security |
| Day 4 PM | Documentation Check | 4h | README accuracy, compliance, license audit |
| Day 5 | Reporting | 8h | Consolidate findings, prioritize, write report, create remediation roadmap |

---

## Roles

| Role | Responsibilities |
|------|-----------------|
| **Lead Auditor** | Owns the full scan, writes the final report, makes severity judgments |
| **Backend Engineer** | Runs PHP static/dynamic analysis, reviews Laravel code, tests API endpoints |
| **Frontend Engineer** | Runs TS static/dynamic analysis, reviews React code, runs Lighthouse |
| **DevOps Engineer** (optional) | Reviews deployment configs, CI/CD, server security |

For a single engineer: rotate through phases sequentially. For two: split by backend/frontend ownership.

---

## Tools Quick Reference

| Tool | Purpose | Install |
|------|---------|---------|
| Laravel Pint | PHP code style | Pre-installed in project |
| PHPStan / Larastan | PHP static analysis | `composer require --dev phpstan/phpstan phpstan/extension-laravel` |
| ESLint | TS/JS linting | Pre-installed in project |
| TypeScript compiler | Type checking | Pre-installed in project |
| PHPUnit | Backend testing | Pre-installed in project |
| Vitest | Frontend testing | Pre-installed in project |
| Lighthouse | Performance/SEO/a11y | `bunx lighthouse` |
| bun audit | Node vulnerability scan | Built-in |
| composer licenses | PHP license audit | Built-in |
| license-checker | Node license audit | `bunx license-checker` |
| ripgrep (rg) | Fast code search | `brew install ripgrep` |
| OWASP ZAP | Dynamic security scan | Docker image |
| Apache Bench (ab) | Load testing | Built-in on macOS |
| Playwright | Browser automation testing | `bunx playwright install` |
| gitleaks | Secret scanning | `brew install gitleaks` |
| MySQL MCP | Database inspection | Configured in `.kilocode/mcp.json` |

---

## Output Directory Structure

```
docs/scan/
├── discovery/
│   ├── backend-tree.md
│   ├── frontend-tree.md
│   ├── php-deps.md
│   ├── node-deps.md
│   ├── api-endpoints.md
│   └── env-matrix.md
├── static-analysis/
│   ├── php-findings.md
│   ├── typescript-findings.md
│   ├── secrets-scan.md
│   ├── dead-code.md
│   └── dependency-vulns.md
├── dynamic-analysis/
│   ├── api-test-results.md
│   ├── lighthouse-report.json
│   ├── runtime-errors.md
│   ├── security-test-results.md
│   └── integration-test-results.md
├── infrastructure/
│   ├── deployment-audit.md
│   ├── config-gaps.md
│   └── server-security.md
├── documentation/
│   ├── doc-gaps.md
│   ├── compliance-check.md
│   └── stale-docs.md
└── REPORT.md                    # Final consolidated report
```
