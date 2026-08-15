Plan: Architecture Remediation — Round 4 (2026-08-15 Review)

## Progress (2026-08-15 execution)

All 25 items done. Extra fix: frontend media/collections clients unwrapped `{data}` after B1 wire-shape unification (backend agent flagged drift mid-run).

- ✅ A1 cms-export.sql untracked + gitignored + regenerated scrubbed (no users/sessions). **Operator action: rotate both admin passwords.**
- ✅ A2 login redirect sanitized — `sanitizeRedirect()` + 5 tests; browser-verified `//evil.com` → `/cms/dashboard`
- ✅ A3 database:backup scheduled unconditionally (in-process fallback)
- ✅ A4 migrate.php in-process Artisan::call; lint-pass, live drill pending staging
- ✅ A5 bootstrap token → `X-Bootstrap-Token` header in docs + package echo
- ✅ B1 MediaFile/Collection store/show/update → Resources, contract-pinned; frontend clients unwrapped
- ✅ B2 `Support/AllowedUploads` shared allowlist, 5 call sites
- ✅ B3 export script: 17 FKs, ENUM/DECIMAL mapping; scrubbed regen
- ✅ B4 seeder prod guard + mahkamahagung typo fix; prod smoke = zero fake content
- ✅ B5 `useFormDirty` wired into 5 legacy editors + 3 tests; browser-verified application editor blocks nav
- ✅ B6 `src/app/cms/error.tsx`
- ✅ C1 taxonomy pivot indexes migration
- ✅ C2 SearchController FULLTEXT branch (MySQL) / LIKE (SQLite) + unit test; prod EXPLAIN pending
- ✅ C3 sipp_schedules composite index
- ✅ C4 trash cascades gallery soft-delete (delete() + trash_expires_at pre-save); restore() hook path
- ✅ C5 MediaFile $fillable trimmed
- ✅ C6 server-side meta.counts; browser-verified 4+0+1 = 5 total
- ✅ C7 useAdminResource fetcher-in-ref + regression test
- ✅ C8 mysqldump flags + off-host prune (retention 14) + marker fields
- ✅ C9 post detail/listing page factories, 18 routes one-liners; browser-verified berita + pengumuman
- ✅ D1 'use client' removed from shared/listing
- ✅ D2 wp-editor-api 8 tests
- ✅ D3 frontend.yml workflow_call; release.yml reuses
- ✅ D4 schema cleanup migration (slug dup index, visitor_stats generated-key unique, RSS down(), backfill tx+guard, dead scopes deleted)
- ✅ D5 doc drift: token transport, frontend path, account leak, deploy script parity, seed claim, smoke-check ref

Gates: backend 929 tests / 1 skipped, pint, phpstan (1G) clean. Frontend 366 tests, typecheck, lint 0 errors, client-boundary OK. Browser-verified: A2, B5, C6, C9, collections create+detail, posts strip.

## Objective

Fix findings from the 2026-08-15 four-layer architecture review. 47 findings; ranked by risk. Priorities: credential leak, deploy-chain contradictions, wire-shape drift, upload allowlist duplication, export integrity.

## Affected Areas

- Repo root: `cms-export.sql`, `.gitignore`
- Frontend auth: `frontend/src/app/cms/login/page.tsx`
- Backend scheduler/bootstrap: `backend/bootstrap/app.php`, `ops/bootstrap/migrate.php`
- Ops: `ops/scripts/cpanel-package.sh`, `ops/scripts/export-sqlite-to-mysql.py`, `ops/{CPANEL_DEPLOYMENT,DEPLOYMENT,BACKUP-RESTORE}.md`
- Backend API: `MediaFileController.php`, `CollectionController.php`, `GalleryController.php`, `UploadController.php`, contract tests
- Seeders: `backend/database/seeders/DatabaseSeeder.php`
- Frontend admin: `src/app/cms/error.tsx`, legacy editors, `use-admin-resource.ts`
- Migrations: pivots, `sipp_schedules`, duplicate slug index

## Steps

### Phase A — Security + deploy truth (hours each)

1. **A1 Remove credential leak** — `git rm --cached cms-export.sql`; add `.gitignore` rule. Regenerate export scrubbed (no `users` table). Flag password rotation for both accounts to operator.
2. **A2 Fix login open redirect** — `login/page.tsx:20,32,45`: `const safe = redirect?.startsWith("/cms") ? redirect : "/cms/dashboard"`. Test: redirect param `//evil.com` stays in-app.
3. **A3 Backup actually runs on cPanel** — `bootstrap/app.php:45`: register `database:backup` unconditionally via in-process `Schedule::call` fallback. Update `ops/cron/web-cms-scheduler.cron.example` if needed.
4. **A4 Fix `proc_open` contradiction** — `ops/bootstrap/migrate.php`: run artisan commands via in-process `Artisan::call`, matching scheduler assumption. Test locally with `proc_open` disabled.
5. **A5 Token transport** — `CPANEL_DEPLOYMENT.md:268`, `cpanel-package.sh:349`: query-string → `X-Bootstrap-Token` header. Grep-verify no `?token=` remains.

### Phase B — High structural

6. **B1 Unify wire shapes** — MediaFile/Collection `store`/`show`/`update` return Resource, not raw model. Extend contract tests to pin store/show/update shapes. Update frontend types if field names shift.
7. **B2 Single upload allowlist** — extract shared rule constant (e.g. `Support\AllowedUploads::rules('image'|'attachment'|'gallery')`); 5 call sites adopt. Existing upload tests gate.
8. **B3 Export integrity** — `export-sqlite-to-mysql.py`: emit FKs from `PRAGMA foreign_key_list`; fix `DECIMAL(5,2)`/enum mapping. Document `php artisan migrate --seed` as supported bootstrap in runbooks.
9. **B4 Seeder prod guard** — wrap content rows (posts, SIPP, visitor stats, surveys, relaas) in `app()->environment('local', 'testing')` guard. Prod boots with settings/credentials only. Also fix `mahlehemahagung` typo.
10. **B5 Dirty guard for 5 legacy editors** — shared `useEditorDirty` diff wired into application/user/statistic/survey/gallery editors.
11. **B6 `/cms` error boundary** — `src/app/cms/error.tsx` mirroring `(public)/error.tsx`.

### Phase C — Medium (data + perf)

12. **C1 Pivot FK indexes** — `post_category.category_id`, `post_tag.tag_id` indexes (new migration).
13. **C2 Search uses FULLTEXT** — `SearchController` `MATCH...AGAINST` on MySQL, LIKE fallback on SQLite; or drop dead indexes. Decide after measuring.
14. **C3 `sipp_schedules` composite index** — `(is_active, hearing_date)`.
15. **C4 Trash cascade parity** — `MediaFileService::trash()` fires `deleted` hook (set `trash_expires_at` via observer), matching `destroy()` gallery behavior.
16. **C5 MediaFile `$fillable`** — remove `deleted_at`/`trash_expires_at`.
17. **C6 Stats strip server counts** — move published/draft/scheduled counts into list response `meta`; or drop strip.
18. **C7 `useAdminResource` stale closure** — fetcher in ref; or collapse into `usePaginatedList`.
19. **C8 Backup dump flags** — `--single-transaction --routines --events`; off-host prune + record in `last-run.json`.
20. **C9 9× detail/listing page dedup** — `createPostDetailPage(pathPrefix)` + `createPostListingPage(category, config)` factories; one line per route.

### Phase D — Low (cleanup, bundle)

21. **D1 Remove `'use client'`** from `shared.tsx`/`listing.tsx`.
22. **D2 Tests for wp-editor-api** — save path, status transitions, slug fallback.
23. **D3 Release frontend `workflow_call` reuse** — release.yml uses frontend.yml, not copy-paste.
24. **D4 Schema fixes** — drop duplicate `collections.slug` index; `visitor_stats` unique hardening; RSS down() asymmetry; taxonomy backfill transaction + down() guard; drop dead model scopes.
25. **D5 Doc drift sweep** — nonexistent `smoke-check.sh` ref, VPS paths, account name leak, `UPDATER_FRONTEND_PATH` contradiction, `cpanel-deploy.sh` vs DEPLOYMENT.md step parity, seeding doc claim.

## Notes / Constraints

- A1 touches git history surface — file stays in past commits; rotation note to operator is mandatory, not optional.
- Updater subsystem sealed: no V2 logic edits. B3/A3-of-prior-plan remain open (drill-gated); not re-litigated here.
- B1 may surface frontend type changes — contract tests are the single source; update both sides.
- C2 depends on prod DB behavior; verify with `EXPLAIN` on staging or keep LIKE fallback.
- Gates: backend `php artisan test` + pint + phpstan; frontend typecheck + test + lint. Browser-verify: login redirect, error boundary, dirty guards.

## Out of Scope

- Updater V1 deletion (drill-gated, prior plan B3)
- Recovery bootstrap relocation (blocked on sealed `LayoutMap::runnerPath`)
- API signature cutover (prod env change)
- WordPress importer changes (fossilized)
- In-app monitoring (external options only)
