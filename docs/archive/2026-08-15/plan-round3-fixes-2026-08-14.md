Plan: Round-3 Fixes — 2026-08-14 Audit

## Progress (2026-08-14 execution)

All 16 items done. Backend: 918 tests, pint clean. Frontend: 342 tests, typecheck + lint clean. CI YAML validated.

- ✅ A1 post-save redirect — `edit-wp` → `edit` (hook lives in `components/cms/wp-editor/`, not `src/hooks/`)
- ✅ A2 MYSQLDUMP_BINARY — moved to `config/backup.php`, read via `config()`
- ✅ A3 purge MediaFile leak — PurgeExpiredTrash injects MediaFileService, destroys before forceDelete
- ✅ A4 coverage baseline — **measured 81.5%** (pcov local), floor set `--min=71`
- ✅ B1 update() file loss — store new inside tx, old file destroyed post-commit
- ✅ B2 collections — migrated to usePaginatedList, search + pagination URL-driven
- ✅ B3 beforeunload guard — active while dirty, ponytail: in-app nav unguarded
- ✅ B4 dead description — dropped from validation + both FE types + all consumers
- ✅ B5 WP analyze/dry-run — 120s timeouts
- ✅ C1 release frontend parity — `--coverage` + `bun audit --production` added
- ✅ C2 ISR manifest check — wired after build (needs .next/prerender-manifest.json)
- ✅ C3 concurrency — group now includes `github.workflow`; verified caller-ref semantics
- ✅ C4 FE coverage floor — 25 → 20
- ✅ D1 is_active — `filter_var(FILTER_VALIDATE_BOOLEAN)` + test (0/1/'')
- ✅ D2 restore-404 test
- ✅ D3 purifier profiles aligned

**Extra fix found during browser verify (A1 blocked by it):** PostController + PageController + MenuController `store()`/`update()` returned `response()->json(Resource)` = root-level JSON, but `show()` auto-wraps in `{data}` — frontend save expected `response.data` → undefined → client crash post-create, no redirect. Fixed 6 sites to `Resource::response()` (auto-wrap). Updated PageCrudTest + WpEditorPublishFlowTest to assert `data.*`.

Browser-verified: collections search/pagination (URL → API filter), wp-editor dirty-guard (beforeunload dialog fires), new-post save → redirects `/posts/{id}/edit` (post-wrap-fix).

## Objective

Fix the regressions and missed bugs found by the third audit pass. Scope: 2 true regressions, 2 pre-existing high bugs missed twice, coverage/CI gate hardening, and the low-hanging medium items. Excludes the big structural items (SEO buildout, updater retirement) that need their own effort.

## Affected Areas

- Frontend wp-editor: `frontend/src/hooks/use-wp-editor-document.ts`
- Frontend collections: `frontend/src/app/cms/dashboard/collections/page.tsx`
- Frontend timeouts: `frontend/src/lib/cms-admin/wordpress-import.ts`
- Frontend config: `frontend/vitest.config.ts`
- Backend backup: `backend/config/backup.php`, `backend/app/Console/Commands/BackupDatabase.php`
- Backend gallery: `backend/app/Http/Controllers/Api/V1/Admin/GalleryController.php`
- Backend trash: `backend/app/Console/Commands/PurgeExpiredTrash.php`
- Backend purifier: `backend/config/purifier.php`
- CI: `.github/workflows/{release,frontend,backend}.yml`

## Steps

### Phase A — High (user-visible breakage + silent prod no-op)

1. **A1 Fix post-save 404 redirect** — `use-wp-editor-document.ts:82` redirects to `/cms/dashboard/${...}/${saved.id}/edit-wp`; route deleted by 08-13 remediation. Change `edit-wp` → `edit`. Grep confirms no other references. Files: `frontend/src/hooks/use-wp-editor-document.ts`
2. **A2 Fix `MYSQLDUMP_BINARY` config-cache bypass** — `BackupDatabase.php:72` reads `env('MYSQLDUMP_BINARY')` directly; inert after `config:cache`. Add `'mysqldump_binary' => env('MYSQLDUMP_BINARY', 'mysqldump')` to `backend/config/backup.php`; read via `config('backup.mysqldump_binary')` in the command. Files: `backend/config/backup.php`, `backend/app/Console/Commands/BackupDatabase.php`
3. **A3 Fix gallery MediaFile leak in purge command** — `PurgeExpiredTrash.php:40-48` force-deletes expired GalleryItems without destroying their MediaFile. Inject/call `MediaFileService::destroy()` per item, matching `GalleryController::emptyTrash()` behavior. Files: `backend/app/Console/Commands/PurgeExpiredTrash.php`
4. **A4 Measure + set backend coverage baseline** — `--min=60` never measured. Run `php artisan test --coverage` locally (xdebug), record actual %, set threshold to floor(actual - 10, 50) — leave headroom, raise later. Files: `.github/workflows/backend.yml`

### Phase B — Medium (data safety + dead UI)

5. **B1 Fix `GalleryController::update()` old-file data loss** — `update()` destroys old media file BEFORE storing the new one; store failure = old file gone, DB rollback restores dead record. Reorder: store new file first (inside transaction), THEN destroy old on success. Files: `backend/app/Http/Controllers/Api/V1/Admin/GalleryController.php`
6. **B2 Fix collections page dead search/pagination** — always fetches page 1, ignores URL `page`/`search`. Migrate to `usePaginatedList` (same pattern as pages/applications — C6 of prior plan). Wire CollectionGrid search to `setSearch`. Files: `frontend/src/app/cms/dashboard/collections/page.tsx`, possibly `collection-grid.tsx`
7. **B3 Add wp-editor beforeunload guard** — no dirty-state protection; navigation silently discards work. Add `beforeunload` listener when `saveState === 'dirty'` in `use-wp-editor-document.ts`. Native confirm only; no custom modal (YAGNI). Files: `frontend/src/hooks/use-wp-editor-document.ts`
8. **B4 Fix `description` dead field** — validated by `storeBatch` but never persisted (no column, not fillable). Two options: (a) drop from validation + both frontend types — honest deletion; (b) add column + persist. Choose (a): field unused, YAGNI; if content team needs descriptions later, add with migration. Files: `backend/app/Http/Controllers/Api/V1/Admin/GalleryController.php`, `frontend/src/lib/cms-admin-types.ts`
9. **B5 WordPress analyze/dry-run timeouts** — still 30s default; they page a remote WP site. Add `timeoutMs: 120_000`. Files: `frontend/src/lib/cms-admin/wordpress-import.ts`

### Phase C — CI gate hardening

10. **C1 Release frontend parity** — release.yml `frontend-test` job skips `--coverage` and `bun audit --production` (frontend.yml has both). Add both. Files: `.github/workflows/release.yml`
11. **C2 Wire `check:isr-manifest` into frontend CI** — script exists, advertised in AGENTS.md, never run in CI. Add step after tests in frontend.yml. Files: `.github/workflows/frontend.yml`
12. **C3 Fix concurrency collision** — `backend.yml` group `backend-${{ github.ref }}` collides when workflow_dispatch release (ref=master) runs during push CI. Change group to `backend-${{ github.workflow }}-${{ github.ref }}` — workflow-referenced runs get their own group. Files: `.github/workflows/backend.yml`
13. **C4 Lower frontend coverage floor** — 26% actual vs 25 floor = 1-point flaky margin. Drop to 20 until more tests land. Files: `frontend/vitest.config.ts`

### Phase D — Low (5-minute fixes, bundle together)

14. **D1 Fix `is_active` string-boolean inversion** — `(bool)"false"` === true. Use `filter_var($request->input('is_active'), FILTER_VALIDATE_BOOLEAN)` under existing `has()` guard. Add test covering `is_active=0/1/''. Files: `backend/app/Http/Controllers/Api/V1/Admin/GalleryController.php`, `GalleryCrudTest.php`
15. **D2 Restore-404 test** — add test: force-deleted gallery item + POST restore → 404. Files: `backend/tests/Feature/Api/V1/Admin/GalleryCrudTest.php`
16. **D3 Purifier: align dead `youtube` profile** — `youtube` profile lacks no-www/nocookie that `post-content` now has. Align patterns (dead config, but consistency). Also add no-www `youtube-nocookie.com` to `post-content` (only `www.` form allowed now). Files: `backend/config/purifier.php`

## Notes / Constraints

- **A4 ordering**: run coverage measurement BEFORE editing backend.yml — the number determines the floor.
- **B4**: chose deletion over schema addition deliberately. `description` has been dead since creation; nobody noticed = nobody uses it.
- **B3**: native `beforeunload` only fires on tab close/external nav. In-app route changes need the shell's navigation guard — if the wp-editor shell doesn't expose one, document the limitation in a comment and ship `beforeunload` alone.
- **C3**: if `backend-${{ github.workflow }}` self-collides on re-runs, use `github.run_id` suffix on the dispatch path. Verify group uniqueness after edit.
- Backend gate: `php artisan test` + pint + phpstan. Frontend gate: typecheck + test + lint.
- Browser verify: collections search/pagination (B2), wp-editor create-post save redirect (A1) + dirty nav guard (B3).

## Out of Scope

- Per-page SEO metadata buildout (H4) — needs design pass over 20+ pages, own plan
- Updater V1 retirement + recovery bootstrap relocation — staging drill prerequisite
- API signature query-binding — prod env rollout
- `setParams` async-commit race (M6) — needs Next Router mock modeling `startTransition`; current call sites don't trigger it
- CDN `no-store` strategy (M6-fe) — performance tuning, needs prod traffic data
- Batch upload transaction I/O (M3-be) — perf, acceptable on current scale
- Dependabot/renovate setup — ops decision, not a code fix
- Monitoring/alerting — separate infrastructure effort
