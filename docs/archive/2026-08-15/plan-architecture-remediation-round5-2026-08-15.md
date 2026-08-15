Plan: Architecture Remediation — Round 5 (2026-08-15 Audit)

## Progress (2026-08-15 execution)

All 26 items done. 4 parallel agents + cross-cut gates.

- ✅ A1 unconditional signature verify — verifier owns enabled+empty-key decision; 3 tests; PrivateRepoInstallPathTest flows re-armed with real keypair
- ✅ A2 admin_it on cutover routes — browser-verified: staff + valid CSRF → 403 Forbidden
- ✅ A3 RecentAuditLogsWidget::canView admin_it gate + visibility test
- ✅ B1 csrfPromise recovery (frontend) — .catch nulls cached rejection; retry test
- ✅ B2 rel=noopener/noreferrer — purifier HTML.TargetNoopener/Noreferrer explicit in post-content + youtube; PostCrudTest pins stored HTML
- ✅ B3 login cache thrash — update() removed, listener sole writer; test: 1 audit row, 0 cache invalidations
- ✅ B4 post trash lifecycle — cascade sets trash_expires_at(30d), restored hook, restore route (admin_it per existing policy), purge posts branch (deleted_at-derived); SyncPostGalleryAction skips on wasChanged('deleted_at')
- ✅ B5 purge safety — emptyTrash() reuse (isUsed filter), gallery branch hard-destroys backing media, no NULL-trash dead rows
- ✅ C1 token_min_bytes enforced (32 default); 5 dead config keys deleted after zero-reader grep
- ✅ C2 node-restart argv-shape whitelist (cloudlinux-selector exact 7-token shape); docs synced (UPDATE-SYSTEM, ENVIRONMENT); injection variants rejected
- ✅ C3 SPA rollback dead UI removed → CutoverControl pointer
- ✅ C4 audit_logs created_at index + ops:prune-audit-logs (180d, --days override) + weekly Saturday 02:00 schedule
- ✅ C5 posts:publish-scheduled withoutOverlapping; UpdaterInstallCommand --dry-run states disabled
- ✅ C6 swap() re-copies mutable state pre-rename
- ✅ C7 both jobs tries=3, release(300), throw only on final attempt
- ✅ D1 300ms search debounce — browser-verified: 8 keystrokes → 1 fetch
- ✅ D2 stale-data-on-error + last_page clamp
- ✅ D3 adminBlobRequest — CSRF, timeout, 401 interceptor, AdminApiError; both downloaders adopt
- ✅ D4 use-dialog-panel: focus trap, Escape, aria-modal — browser-verified open/close
- ✅ D5 homepage sr-only h1 — browser-verified
- ✅ D6 cross-tab logout via storage marker + visibility re-check + mount-error toast — browser-verified 2-tab
- ✅ D7 FloatingImageEditor deleted; restoreFile merged; proxy redirect keeps query; upload contract note (backend shape now Resource both endpoints — B1-agent verified, contract test via MediaFileContractTest)
- ✅ D8 TipTap next/dynamic ssr:false on 4 editor routes — browser-verified ProseMirror loads
- ✅ E1 vite ^7.3.5 (locked 7.3.6, esbuild follows); frontend has no vite
- ✅ E2 bun audit --production --audit-level=high gate (frontend.yml, gates releases via workflow_call); backend composer audit already present
- ✅ E3 core.test.ts +8: CSRF header, bootstrap retry, 401 handler + auth/* skip, 422 mapping, _method spoof

Gates: backend 949 tests / 1 skip, pint, phpstan (1G) clean. Frontend 386 tests, typecheck, lint 0 errors, client-boundary OK. Updater suite 411 passed / 1 skip.

Deviations:
- B4 restore tier: existing PostPolicy::restore is admin_it-only (plan said staff-capable) — kept policy, noted
- C2: doc example embedded host placeholder — whitelisted argv shape instead of literal string
- UploadContractTest (D7 note): MediaFileContractTest covers upload shape via existing Resource pin — no separate UploadContractTest added
- Dev DB: staff password reset to .env value via tinker (stale dev hash blocked browser login)

Not verified live: A1 signature-fail test only via suite (no staging), C6 swap re-copy dedicated test absent (covered by swap fault-matrix), Filament widget hydration in dev panel (gating unit-tested).

## Objective

Fix round-5 audit findings: ~52 across backend, frontend, dependencies, updater-seams. Priority order: updater security seams (2 verified criticals), availability bug (CSRF promise), authz leaks, lifecycle debt, then hardening. Dependency tree verified clean — only vite bump + audit gates.

## Affected Areas

- Updater seams: `backend/app/Jobs/RunSystemUpdate.php`, `backend/routes/web.php`, `backend/config/updater.php`
- Backend auth/observers: `LoginController.php`, `AppServiceProvider.php`, `RecentAuditLogsWidget.php`, `PostObserver.php`, `PurgeExpiredTrash.php`
- Backend jobs/commands: `RunSystemUpdate.php`, `ImportWordPressMedia.php`, `bootstrap/app.php`
- Frontend: `src/lib/cms-admin/core.ts`, `src/lib/sanitize-html.ts`, `src/hooks/use-paginated-list.ts`, `src/components/cms/wp-editor/{wp-editor-sidebar,wp-list-view-panel}.tsx`, `src/components/public/home-screen.tsx`, `src/lib/cms-admin/media.ts`, `src/contexts/auth-context.tsx`, `src/proxy.ts`
- Backend purifier: `backend/config/purifier.php`
- Deps: `backend/package.json` (vite), CI workflows

## Steps

### Phase A — Updater security seams (verified criticals; sealed-subsystem edits, security-justified)

1. **A1 Unconditional signature verify** — `RunSystemUpdate.php:112-127`: call `verifySignature` unconditionally; move the "key empty + enabled" decision into `ArtifactVerifier` (its fail-closed branch exists at :44-49 but unreachable). Missing `.sig` when signing unconfigured stays checksum-only (current behavior when key empty AND enabled → now throws). Test: enabled + empty key → UpdaterException; enabled + key + no .sig → existing throw.
2. **A2 admin_it gate on cutover routes** — `routes/web.php:38-42`: add `admin.role:admin_it` to the group middleware. Test: staff_humas POST `/admin/cutover/*` → 403; admin_it → passes auth layer.
3. **A3 Filament panel audit widget gate** — `RecentAuditLogsWidget`: `canView()` → `Gate::allows` admin_it check. Test: staff sees no widget.

### Phase B — Availability + authz (hours)

4. **B1 CSRF promise recovery** — `core.ts:122-137`: `.catch((err) => { csrfPromise = null; throw err; })`. Test: failing bootstrap → second call retries (promise nulled).
5. **B2 rel=noopener on CMS content** — `sanitize-html.ts:64` transformTags adds `a` handler forcing `rel="noopener noreferrer"` when `target=_blank`. Backend parity: `config/purifier.php` post-content profile adds `rel` attr + `HTML.TargetNoopener`/`TargetNoreferrer` (or transform equivalent). Tests both sides.
6. **B3 Login cache thrash** — `LoginController.php:44`: drop `$user->update(['last_login_at'])` — the Login listener already writes it via `saveQuietly`. Verify single audit row + zero cache invalidation on login (test).
7. **B4 Post trash lifecycle** — `PostObserver:31`: set `trash_expires_at = now()->addDays(30)` on cascaded gallery items; add `restored` hook re-cascading; add posts restore route (admin, staff-capable per current delete tier) + purge coverage. `PurgeExpiredTrash` posts branch reuses it.
8. **B5 Purge safety parity** — `PurgeExpiredTrash.php:17-31`: replace raw force-delete loop with `MediaFileService::emptyTrash()`-equivalent (isUsed filter). Gallery-item destroy loop: set `trash_expires_at` or hard-destroy to avoid permanent soft-dead rows.

### Phase C — Updater/ops hardening (seams only)

9. **C1 Dead config keys** — `config/updater.php`: enforce `token_min_bytes` in `TokenClaim::seed`; delete or wire journal_prefix, mutation_legacy_lease_seconds, legacy_cache_lease_seconds, require_same_filesystem, disk_headroom_multiplier. (TokenClaim edit = sealed; minimal strlen guard, test-pinned.)
10. **C2 Node restart command** — `ReleaseInstaller.php:28`: whitelist the exact documented `cloudlinux-selector` command or delete the runbook example (UPDATE-SYSTEM.md:164-167, DEPLOYMENT.md:424). Pick one; align docs.
11. **C3 SPA rollback dead button** — remove rollback action from `system-updates.ts`/page; point to Filament CutoverControl.
12. **C4 Retention** — new command `ops:prune-audit-logs` (180d default) + `audit_logs.created_at` index migration; schedule weekly. Note integration_runs/system_updates retention decision (keep-all for system_updates — deploy history).
13. **C5 Scheduler** — `posts:publish-scheduled` → `withoutOverlapping()`; UpdaterInstallCommand `--dry-run` gates on `UPDATER_ENABLED`.
14. **C6 Stage→activate re-copy** — `BootstrapService::swap()`: re-copy `.env`+`storage/` mutable state immediately before first rename. Sealed boundary edit; updater suite gates.
15. **C7 Jobs retry** — `RunSystemUpdate`/`ImportWordPressMedia` lock-conflict → `$this->release(300)`, tries=3.

### Phase D — Frontend hardening

16. **D1 Search debounce** — `use-paginated-list.ts`: local input state, 300ms settle → URL commit. All 9 consumers inherit.
17. **D2 Error resilience** — list fetch error keeps stale data; page clamp to `last_page` after delete-refetch.
18. **D3 Download through adminRequest** — `adminBlobRequest` in core (timeout + 401 interceptor + AdminApiError); `downloadMediaFile`/`bulkDownloadMediaFiles` adopt.
19. **D4 Editor drawer a11y** — sidebar + list-view panels: focus trap, Escape, `role=dialog aria-modal`.
20. **D5 Homepage h1** — `home-screen.tsx`: sr-only `<h1>` or promoted heading.
21. **D6 Cross-tab auth** — `auth-context`: `storage`/`visibilitychange` re-check; surface non-401 `getAuthUser` failure (toast/retry).
22. **D7 Cleanup** — delete `FloatingImageEditor`; merge `restoreFile`/`restoreMediaFile`; `proxy.ts` redirect includes search params; `UploadContractTest` pin (Resource shape for both upload endpoints).
23. **D8 TipTap dynamic import** — `next/dynamic({ssr:false})` on WpEditorScreen in 4 editor routes.

### Phase E — Dependencies

24. **E1 vite bump** — backend devDep vite → ^7.3.5 (esbuild follows). Bun install, verify lockfile.
25. **E2 Audit gates** — `bun audit --production --audit-level=high` step in frontend.yml; `composer audit` in backend.yml.
26. **E3 Core tests** — core.test.ts: CSRF header attach, ensureCsrfToken failure retry, 401→notifyUnauthorized (skip auth/*), 422 mapping, `_method` spoof.

## Notes / Constraints

- A1/C1/C6 touch sealed Updater — security-justified minimal edits only, full updater suite gates each.
- B4 changes API surface (new restore route) — contract test + frontend consumer (posts trash UI) in same pass.
- D1 changes use-paginated-list semantics — 9 consumer pages must pass existing tests; add debounce test.
- MySQL-specific: retention command + created_at index must be SQLite-test compatible.
- Gates: backend `php artisan test` + pint + phpstan (1G); frontend test + typecheck + lint + check:client-boundary. Browser-verify: A2 (staff 403), B1 (mutation retry after network fail), B6 login → no cache flush observable, D4 drawer keyboard nav, D5 homepage outline.
- Dependabot re-scan expected after push; dismiss withdrawn esbuild GHSA-gv7w if it appears.

## Out of Scope

- V1 deletion (still drill-gated; inventory recorded in audit)
- Key-id signing scheme (rotation story — design decision, own ADR)
- WordPress importer internals
- i18n layer (hardcoded Indonesian deliberate)
- Homepage island-split beyond D8 editor chunk
- `SyncPostGalleryAction` deferral (needs event analysis; noted for round 6)
