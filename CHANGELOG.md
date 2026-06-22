# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.1.2] - 2026-06-22

### Changed
- CI: release workflow now runs backend and frontend test jobs before packaging; the package job fails if either test job fails

## [1.1.1] - 2026-06-22

### Fixed
- CI: Backend Pint check failing on `tests/Feature/Updater/PrivateRepoInstallPathTest.php` due to inline FQCNs instead of `use` imports
- CI: Drop Node.js 20 from Frontend CI matrix (deprecated on GitHub Actions runners, Next.js 16 needs 22+)
- CI: Add least-privilege `permissions` blocks to Backend and Frontend workflows
- CI: Remove dead `if command -v bun / else npm` fallback branches in Frontend CI (setup-bun always installs bun)

## [1.1.0] - 2026-06-21

### Added
- Updater: Release notes display, auto-check cron, private repo guidance
- WordPress import: preserve sticky flag in import mapping meta
- WordPress import: queued media import job with admin dispatch endpoint
- WordPress import: promote first inline image to featured when WP has no featured media
- WordPress import: import WordPress pages as post_type=page
- WordPress import: preserve multiple categories and tags per post
- Visitors: yearly stat and admin analytics with date range and chart breakdown
- cPanel release packaging: tar + zip artifacts with SHA256, manifest.json, version normalization, forbidden file scan
- Release workflow: tag and manual dispatch with draft/prerelease flags

### Fixed
- API: return 404 from MediaFileController download when file missing
- Auth: restrict menu, case statistic, and application admin routes to admin_it
- UI: stack Home sidebar on mobile and bump ghost button touch target
- Deps: bump guzzlehttp/guzzle and guzzlehttp/psr7 (CVE-2026-55766, CVE-2026-55767)
- CI: add year field to test fixtures for VisitorStats type
- CI: release workflow package verification (tar -O placement, PACKAGE var for CHECKSUM)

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
