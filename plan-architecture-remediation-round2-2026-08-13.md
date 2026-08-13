# Plan: Architecture Remediation Round 2 — 2026-08-13

## Objective

Resolve the 6 findings from the second-pass architecture audit. Findings 1–5 are new code-level issues; finding 6 (Updater) is tracked by ADR and deferred to operator decision.

## Affected Areas

| Finding | Area |
|---------|------|
| F1 | `backend/app/Services/` vs `backend/app/Support/` namespace split |
| F2 | `frontend/src/app/cms/dashboard/*/page.tsx` god components |
| F3 | `backend/database/factories/` coverage gaps |
| F4 | `frontend/src/lib/cms-{types,admin-types}.ts` hand-maintained mirrors |
| F5 | Frontend test coverage (26 files / 273 source files = 10%) |
| F6 | `backend/app/Services/Updater/` — deferred (ADR-001 pending) |

---

## Steps

### F1 — Consolidate domain services under `app/Services/`

**Problem**: `MediaFileService` and `PostMediaCleanupService` live in `app/Services/`, but `RssSyncService`, `SippSyncService`, `YoutubeSyncService`, `VisitorStatsService` live in `app/Support/`. Both do the same kind of domain work. No consistent rule.

**Affected files**:
- `backend/app/Support/Integrations/RssSyncService.php`
- `backend/app/Support/Integrations/SippSyncService.php`
- `backend/app/Support/Integrations/YoutubeSyncService.php`
- `backend/app/Support/Visitors/VisitorStatsService.php`
- All consumers (controllers + console commands) that import these classes.

**Steps**:
1. Create `backend/app/Services/Integrations/` and `backend/app/Services/Visitors/`.
2. Move `RssSyncService.php`, `SippSyncService.php`, `YoutubeSyncService.php` to `Services/Integrations/` with namespace `App\Services\Integrations`.
3. Move `VisitorStatsService.php` to `Services/Visitors/` with namespace `App\Services\Visitors`.
4. Update all `use App\Support\Integrations\*` and `use App\Support\Visitors\*` imports to `App\Services\...` across controllers and console commands.
5. Keep `app/Support/` for stateless helpers: `ApiSignature/`, `Net/SafeOutboundUrl`, `LikePattern`, `AuditLogger`, `HomepagePayload`, `Media/MediaUsageResolver`, `Updater/NonceProvenance`.
6. Run `composer dump-autoload`, `php artisan test`, `./vendor/bin/pint --test`, `./vendor/bin/phpstan analyse`.

**Risk**: Low — mechanical namespace change, no logic touched. Test suite catches missed imports.
**Verification**: All backend checks green.

---

### F2 — Decompose god dashboard pages

**Problem**: Six CMS dashboard pages are 350–628 lines, mixing data fetching, state, UI, and business logic.

**Affected files** (worst first):
- `frontend/src/app/cms/dashboard/menus/page.tsx` (628)
- `frontend/src/app/cms/dashboard/sipp-schedules/page.tsx` (460)
- `frontend/src/app/cms/dashboard/wordpress-import/page.tsx` (429)
- `frontend/src/app/cms/dashboard/collections/[id]/page.tsx` (412)
- `frontend/src/app/cms/dashboard/statistics/page.tsx` (371)
- `frontend/src/app/cms/dashboard/gallery/page.tsx` (371)

**Steps**:
1. **Menus page first** (highest value, clearest split):
   - Extract pure helpers (`flattenMenuTree`, `buildParentOptions`, `LocationFilter` type) into `frontend/src/lib/menu-utils.ts` alongside existing `menu-reorder.ts`.
   - Extract data-fetching + DnD state into `frontend/src/hooks/use-menu-manager.ts` following the `use-admin-resource.ts` pattern.
   - Page component becomes <150 lines: render only.
2. **Repeat pattern** for sipp-schedules, statistics, gallery pages: extract a `use-*` hook per page and pure helpers to `lib/`.
3. WordPress import and collections pages: defer to a follow-up if they resist clean splitting — mark with `ponytail:` comment.
4. Run `bun run typecheck`, `bun run lint`, `bun run test`.

**Risk**: Medium — pages are live UI. Decompose one page at a time, verify each in browser.
**Verification**: Typecheck + lint + tests pass; manual browser check of menus page (drag-reorder, CRUD, parent selection).

---

### F3 — Add model factories

**Problem**: 12 of 23 models have no factory, including `Category` and `Tag` (newly-migrated taxonomy) and actively-written models (`VisitorStat`, `RssItem`, `SippSchedule`).

**Steps**:
1. Create factories for the 6 highest-value models:
   - `CategoryFactory` (name, slug)
   - `TagFactory` (name, slug)
   - `PostMediaFactory` (post_id, media_id, sort_order)
   - `RssItemFactory` (guid, source_name, title, source_url)
   - `SippScheduleFactory` (fields from `sipp_schedules` migration)
   - `VisitorStatFactory` (fields from `visitor_stats` migration)
2. Each factory uses `Faker` matching existing factory conventions (check `PostFactory`, `MediaFileFactory`).
3. Add a single regression test that creates one record via each new factory and asserts persistence.
4. Run `php artisan test --testsuite=Unit`.

**Risk**: None — factories are additive, no production code touched.
**Verification**: Unit tests pass, factories generate valid records.

---

### F4 — Reduce type-mirror drift risk

**Problem**: `cms-types.ts` (541) and `cms-admin-types.ts` (622) are hand-maintained. Only 3 contract tests pin 99 routes.

**Decision point**: Two options. **Option (b) is preferred** — generate types from `backend/storage/api-specs/openapi.json` (already committed and CI-regenerated).

**Steps**:
1. **Spike** (1 hour, no code): verify `backend/storage/api-specs/openapi.json` contains full request/response schemas for all 99 routes. If schemas are incomplete, Option (b) is blocked without expanding Scramble annotations first.
2. If viable: add a `openapi-typescript` generation step to `frontend/package.json` scripts (`bun run gen:types`), outputting to `frontend/src/lib/generated-api-types.ts`.
3. Replace hand-maintained `cms-types.ts` / `cms-admin-types.ts` imports with generated types over 2–3 PRs (not one big bang).
4. Keep the existing 3 contract tests; add 3–5 more for the most drift-prone endpoints (posts, gallery, media-files, menus, settings).
5. Run `bun run typecheck`, `bun run build:validation`.

**Risk**: Medium — changing type definitions across the frontend touches many files. Do it incrementally.
**Verification**: Typecheck passes, no `any` escapes introduced.

---

### F5 — Expand frontend test coverage

**Problem**: 10% test ratio vs 54% backend. Admin dashboard surface almost entirely untested.

**Steps** (in dependency order — F2 first):
1. **After F2 decomposition**, write tests for:
   - `use-admin-resource.ts` (already has one test — expand to cover error, loading, refresh paths)
   - `cms-admin-client` modules (`auth.ts`, `core.ts`, `crud.ts`, `media.ts`, `menus` reorder logic)
   - `menu-utils.ts` (pure helpers — easy win)
2. Add tests for the pure helper modules that already exist: verify `menu-reorder.ts` coverage, add missing edge cases.
3. Target: raise from 26 to ~40 test files. Prioritize pure logic over component rendering.
4. Run `bun run test`.

**Risk**: Low — additive tests, no production code changes.
**Verification**: `bun run test` passes, new tests exercise real logic (not snapshots).

---

### F6 — Updater (deferred)

**Status**: Tracked by `docs/adr-001-updater-scope.md`. Awaiting operator decision:
- Option B (git-pull deploy) if cPanel SSH available → eliminates ~11,600 LOC.
- Option C (extract to package) otherwise.
- Option A (status quo) if both blocked.

No code changes. The ADR's next-steps section lists operator action items.

---

## Notes / Constraints

- **F1 and F3 are low-risk mechanical changes** — do them first for quick wins.
- **F2 must precede F5** — writing tests for god pages is pointless until they're decomposed.
- **F4 is gated on a spike** — verify OpenAPI schemas are complete before committing to generated types. If incomplete, fall back to expanding contract tests only (Option a).
- **F5 is incremental** — no one-shot test-rewrite. Add tests as logic is extracted in F2.
- **F6 is deferred** — no code until operator decision.

## Out of Scope

- Rewriting or splitting Updater V2 (deferred to ADR-001)
- Nonce-based CSP for inline scripts (documented accepted-risk)
- Migrating away from SQLite/MySQL dual-database
- WordPress importer refactoring (fossilized, still wired, documented)
- Removing hand-maintained types in one shot (F4 is incremental)
- Server-side PHP config (`expose_php`) — must be applied on server, not repo

## Progress

- ✅ F1 — Services/Support consolidated: `Support/Integrations/` + `Support/Visitors/` moved to `Services/`. 872 backend tests, PHPStan, Pint all green.
- ✅ F2 — Menus page decomposed: 628 → 497 lines. Extracted `lib/menu-utils.ts` (pure helpers) + `components/cms/menu-sortable-item.tsx` (sortable item). Remaining 5 god pages deferred.
- ✅ F3 — 6 factories added: Category, Tag, PostMedia, RssItem, SippSchedule, VisitorStat. Category/Tag gained `HasFactory`. Regression test passes.
- ✅ F4 — Spike done: OpenAPI spec has 91 paths but only 36% of responses carry JSON schemas. Generated types blocked; fall back to expanding contract tests (not done this pass).
- ✅ F5 — 3 new frontend test files (13 tests): `menu-utils.test.ts`, `file-utils.test.ts`, `cms-admin/core.test.ts`. Total 29 files / 238 tests, all green.
- ✅ F6 — Deferred (ADR-001 pending operator decision).

## Verification Checklist

- [x] F1: Services/Support consolidation — all backend checks green
- [x] F2: Menus page decomposed — typecheck/lint/test green (browser check not performed)
- [x] F3: 6 factories added — unit tests green
- [x] F4: OpenAPI spike done — decision recorded
- [x] F5: 13 new tests — bun run test green
- [ ] F6: ADR-001 still pending — no action required
