# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Security: Rate limiting on all public API endpoints (`throttle:api`)
- Security: Stricter rate limits on `/search` (30/min) and `/visitors` (10/min)
- Security: CORS configuration restricting origins to `FRONTEND_URL`
- Security: Apache security headers (X-Frame-Options, X-Content-Type-Options, X-XSS-Protection, Referrer-Policy)
- Security: Visitor data retention policy with `visitors:purge` command (90-day retention)
- Privacy: Privacy policy page at `/kebijakan-privasi`
- DX: PHPStan static analysis with Larastan (level 6)
- DX: API documentation at `docs/api.md`
- DX: Frontend README with setup instructions
- DX: Test coverage reporting in Vitest
- DX: Pre-commit hooks with Husky for linting

### Changed
- Security: Updated `filament/filament` to 4.9.1 (CVE-2026-33080)
- Security: Updated `league/commonmark` to 2.8.2 (CVE-2026-33347)
- Performance: Added eager loading (`with()`) to eliminate N+1 queries in PostController and HomepagePayload
- DX: Applied Laravel Pint fixes across 171 files
- DX: Updated npm dependencies to latest compatible versions

### Fixed
- Security: `npm audit fix` resolved 4 vulnerabilities (flatted, picomatch)
- Performance: PHPUnit test timeouts resolved (21 tests pass in 1.30s)
- DX: Frontend test timeouts fixed with `pool: "forks"` configuration
- DX: ESLint and TypeScript configurations aligned

## [1.0.0] - 2026-03-29

### Added
- Initial release of PN Tanah Grogot Web CMS
- Laravel 12 backend with Filament admin panel
- Next.js 16 frontend with TypeScript
- Headless CMS architecture
- Public API with 14 endpoints
- Visitor tracking and statistics
- Integration with SIPP, RSS feeds, YouTube
- Case statistics visualization
- Survey results display
- Audit logging for admin actions
- WordPress migration tools

### Security
- Admin authentication via NIP + password
- Role-based access control (Admin IT, Staff Humas)
- Daily automated database backups
- Signed URLs for preview routes
- Input validation on all endpoints
