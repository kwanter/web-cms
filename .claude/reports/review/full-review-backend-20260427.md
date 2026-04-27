# Full Review Summary: backend/

**Review Date:** 2026-04-27
**Reviewed By:** Claude Code Review System (4-agent parallel)
**Scope:** Laravel 12 + Filament v4 backend (~14k lines, 53k total), 66 tests passing

---

## Levels Completed

- [x] L1: Peer Review (code-quality)
- [x] L2: Architecture Review (architect)
- [x] L3: Security Review (security-engineer)
- [x] L4: Reliability Review (SRE)

---

## BLOCKING Issues (Must Fix Before Merge)

| Level | Issue | Location | Severity |
|-------|-------|----------|----------|
| L1 | Ghost duplicate files (36 files with trailing space in name) | `app/* 2.php` | BLOCKING |
| L1 | `Auth::attempt()` without explicit `guard('web')` | `LoginController.php:19` | BLOCKING |
| L1 | `last_login_at` never written on login | `LoginController.php` | BLOCKING |
| L1 | `SearchController` throws raw DB error on fulltext failure | `SearchController.php:31` | BLOCKING |
| L3 | XXE in SIPP sync HTML parsing (`DOMDocument::loadHTML` without entity disabling) | `SippSyncService.php:69` | CRITICAL |
| L3 | Missing `GalleryItemPolicy` — `destroy(force)` and `emptyTrash()` always fail with 500 | `GalleryController` | CRITICAL |
| L3 | `author_id` mass-assignment on Post model | `Post.php:$fillable` | CRITICAL |
| L3 | `bulkRename`/`bulkDownload` bypass `MediaFilePolicy` — any user can access any file | `MediaFileController` | HIGH |
| L3 | `bulkRestore` has zero authorization check | `MediaFileController` | HIGH |

---

## Non-Blocking Issues (Should Fix)

| Level | Issue | Location | Priority |
|-------|-------|----------|----------|
| L1 | `MediaFileController::usage()` loads all posts into memory — O(n) memory | `MediaFileController.php:124` | HIGH |
| L1 | Bulk download leaves orphaned ZIP on error | `MediaFileController.php:374` | MEDIUM |
| L1 | Homepage cache invalidated on every audit event (55s TTL + bust = never cached) | `AuditObserver.php` | HIGH |
| L1 | Deactivated users bypass `RequireAdminRole` via active Sanctum session | `RequireAdminRole.php` | HIGH |
| L1 | SettingController silently skips nonexistent keys | `SettingController.php:47` | MEDIUM |
| L1 | PostController cache-forget race condition | `PostController.php:269` | MEDIUM |
| L1 | MenuController N+1 on recursive delete | `MenuController.php:171` | MEDIUM |
| L2 | `HomepagePayload::make()` is a god class — 10+ queries across 10 models | `HomepagePayload.php` | HIGH |
| L2 | `Setting::value()` makes 15+ uncached DB calls per request | `Setting.php` | HIGH |
| L2 | `MediaFileController` at 505 lines — should split into 3 controllers | `MediaFileController.php` | MEDIUM |
| L2 | Missing Form Request classes for most admin controllers | Multiple controllers | MEDIUM |
| L2 | SIPP HTML scraper has no retry/circuit-breaker | `SippSyncService.php` | MEDIUM |
| L4 | No try-catch on `HomepagePayload::make()` — SIPP/RSS failure kills homepage | `HomepageController` | CRITICAL |
| L4 | No DB transactions on multi-step ops (WordPressImporter, SyncPostGalleryAction) | Multiple | CRITICAL |
| L4 | Integration sync commands re-throw exceptions — kills scheduler | Sync commands | HIGH |
| L4 | `throw: false` on storage disks — silent upload failures | `filesystems.php` | HIGH |
| L4 | `LOG_LEVEL=debug` in .env.example | `.env.example` | HIGH |
| L4 | No env validation at boot | Bootstrap | MEDIUM |
| L4 | No `withoutOverlapping()` on scheduled commands | `Console/Kernel.php` | MEDIUM |

---

## Tech Debt (Deferred)

Items marked "won't fix now":

| ID | Description | Impact | Source |
|----|-------------|--------|--------|
| TD-001 | `author_id` in `$fillable` on Post — mass-assignment risk | Critical | L3-security |
| TD-002 | No `GalleryItemPolicy` — destroy/emptyTrash fail with 500 | Critical | L3-security |
| TD-003 | XXE in SippSyncService HTML parsing | Critical | L3-security |
| TD-004 | HomepagePayload god class + Setting::value() N+1 | High | L2-arch, L1-peer |
| TD-005 | MediaFileController at 505 lines — split into CRUD/bulk/trash | Medium | L2-arch |
| TD-006 | SIPP HTML scraper has no retry/circuit-breaker | Medium | L2-arch, L4-sre |
| TD-007 | No `withoutOverlapping()` on scheduled commands | Medium | L4-sre |
| TD-008 | LOG_LEVEL=debug in .env.example | High | L4-sre |

---

## Recommendations

1. **XXE fix first** — disable external entities before `loadHTML()` in SippSyncService
2. **Create GalleryItemPolicy** — at minimum for destroy/forceDelete/emptyTrash
3. **Remove `author_id` from Post $fillable** — ownership is a backend concern, not user input
4. **Add guard('web')** in LoginController — prevent silent auth against wrong guard
5. **Wrap HomepagePayload::make() in try-catch** — return cached or partial data on failure
6. **Delete the 36 ghost files** — `find backend/app -name "* 2.php" -delete`
7. **Fix cache invalidation order** — bust cache only after SyncPostGalleryAction succeeds

---

## Verdict

- [ ] **CHANGES REQUESTED**: 9 blocking issues (4 from L1, 5 from L3) must be resolved before merge
- Security: 1 critical, 4 high — XXE and missing authorization are exploitable
- Architecture: god class patterns and N+1 queries are sustainable short-term but will degrade
- Reliability: homepage is a single point of failure with no graceful degradation

---

## Report Links

- L1: `.claude/reports/review/L1-peer-backend-20260427.md`
- L2: `.claude/reports/arch/L2-arch-backend-20260427.md`
- L3: `.claude/reports/security/L3-security-backend-20260427.md`
- L4: `.claude/reports/sre/L4-reliability-backend-20260427.md`