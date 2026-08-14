Plan: Architecture Improvements — 2026-08-14 Review

## Progress (2026-08-14 execution)

- ✅ A1 fail-closed signatures — ArtifactVerifier throws when enabled + no key (only sealed-logic edit; test-pinned)
- ✅ A2 backup visibility — last-run.json marker + Filament widget row
- ⚠️ A3 recovery relocation — source moved to `backend/recovery/`, docs updated; deploy target BLOCKED (LayoutMap::runnerPath hardcoded in sealed code; needs redesign for out-of-docroot, fed into B1 drill as input)
- ✅ A4 off-host backup docs + File-Manager restore drill
- ✅ B1 V1-retirement drill appendix in UPDATE-SYSTEM.md (B3 blocked until drill passes)
- ✅ B2 updater defaults flipped — legacy off, V2 on; legacy tests pin config explicitly
- ⏸ B3 V1 deletion — gated on drill
- ✅ C1 SEO — PublicPostResource emits seo fields, buildPostMetadata/buildListingMetadata helpers, 10 detail + 9 listing pages + homepage
- ✅ D2 dirty nav guard — EditorDirtyProvider + DirtyNavShell; FIXED provider-order bug found in browser verify (consumer was above its own provider, reading no-op default); regression test added
- ✅ D3 responsive — dashboard-main fluid, 390px no overflow
- ⏸ D1 editor skeleton hook — skipped (time-boxed)
- ⏸ D4 observability — not started
- ⏸ D5 signature cutover — not started (prod env change)

Gates: backend 919 tests, pint, phpstan clean; frontend 349 tests, typecheck, lint clean. Browser-verified: SEO titles/OG on detail+listing, 390px responsive, dirty guard blocks nav.

## Objective

Execute the 8 ranked improvements from the architecture review. Phases ordered by risk-reduction-per-hour: production safety first (Phase A), the big structural win second (Phase B), then user-visible and fill-in work.

## Affected Areas

- Backend updater: `backend/config/updater.php`, `backend/app/Services/Updater/{ArtifactVerifier,LegacyInterop}.php`, `backend/bootstrap-runner/`
- Backend ops: `backend/app/Filament/Widgets/IntegrationHealthWidget.php` (or health widget location), `ops/{UPDATE-SYSTEM,BACKUP-RESTORE}.md`
- Frontend SEO: `frontend/src/app/(public)/**/page.tsx`, `frontend/src/lib/cms-client.ts`
- Frontend admin: `frontend/src/components/cms/wp-editor/**`, `frontend/src/app/cms/dashboard/layout.tsx`
- Env/infra: `ops/cpanel.env.template`, release pipeline envs
- API signing: frontend+backend env (no code)

## Steps

### Phase A — Production safety (hours each, do first)

1. **A1 Fail-closed release signatures** — `ArtifactVerifier.php:34-39`: empty `UPDATER_RELEASE_SIGNING_PUBLIC_KEY` currently skips Ed25519 verification (SHA-256 only). Change: when `UPDATER_ENABLED=true` and key is empty, refuse to install — throw `UpdaterException` with actionable message. Update `config/updater.php` docs. Test: existing verifier tests + new fail-closed case.
   Files: `backend/app/Services/Updater/ArtifactVerifier.php`, tests.

2. **A2 Backup failure visibility** — locate the Filament health widget (`IntegrationHealthWidget.php:30` shows integration status). Add last-backup status: read newest file in `storage/app/backups` (or backup state row if one exists), show age + success/fail. Wire `BackupDatabase` to write a status marker (cache key or JSON file) the widget reads. Keep it read-only — no new tables.
   Files: `backend/app/Console/Commands/BackupDatabase.php`, widget, `ops/BACKUP-RESTORE.md`.

3. **A3 Recovery bootstrap out of blast radius** — recovery runner `bootstrap-v1.php` deploys to `backend/public/`, overwritten by the tree swap it must recover from. Move source to `backend/recovery/bootstrap-v1.php`; change deploy target to a path outside the swapped `public/` tree (read `config/updater.php:163-173` first — target is env-configurable; if so, default changes + docs, no code). Exclude `backend/recovery/` from package inventory in `cpanel-package.sh`. Update `ops/UPDATE-SYSTEM.md` recovery section.
   Files: `backend/recovery/` (new), `backend/config/updater.php` (defaults only), `ops/scripts/cpanel-package.sh`, `ops/UPDATE-SYSTEM.md`.
   ⚠️ Updater subsystem is sealed — this is config/packaging/layout change, not logic. Run updater test suite after.

4. **A4 Backup off-host enforcement + restore drill doc** — `BACKUP_OFFHOST_PATH` exists (fail-soft). Add to `ops/cpanel.env.template` as REQUIRED-in-prod (uncommented with placeholder), document in `BACKUP-RESTORE.md` including the no-SSH File-Manager restore drill as a checklist. No code — docs + template.
   Files: `ops/cpanel.env.template`, `ops/BACKUP-RESTORE.md`.

### Phase B — Updater V1 retirement (structural, needs drill)

5. **B1 Staging drill prerequisite** — document the exact drill: fresh staging cPanel (or local docker equivalent), run full cutover with V2-only defaults, verify rollback path. Add as `ops/UPDATE-SYSTEM.md` appendix. (Execution of the drill itself may be a separate human task — plan records it as the gate.)
6. **B2 Flip defaults** — `config/updater.php`: `legacy_enabled` default `true`→`false`, `v2_enabled` `false`→`true`. Aligns code with what UPDATE-SYSTEM.md already claims. Full updater suite + preflight must pass.
7. **B3 Delete V1 surface** — after drill gate: remove `LegacyInterop.php`, V1 entry points (`SystemUpdateController` V1 path, `RunSystemUpdate` job queueing if V2 has its own), `bootstrap-runner/` duplicate (superseded by A3 relocation). Keep V1 database tables (`SystemUpdate` rows) — read-only history. Update `backend/app/Services/Updater/README.md` dependency map. Est. ~5k LOC recovered.
   ⚠️ Blocked on B1 drill sign-off. If drill can't run this cycle, ship B2 only (safe: defaults flip, V1 code still present).

### Phase C — User-visible (best effort/impact)

8. **C1 Per-page SEO** — detail pages (`berita/[slug]` etc., `halaman/[slug]`): `generateMetadata` reading `seo_title`/`seo_description` from the fetched post (fallback: title + excerpt). Listing pages: category-based titles ("Berita — PN Tanah Grogot"). `getPosts`/`getPost` already return the fields — verify mappers pass them through; add if dropped. Update `cms-types.ts` if fields missing. OG tags via metadata API.
   Files: 10 detail page.tsx files (or extract shared helper `buildPageMetadata()`), `frontend/src/lib/cms-{client,mappers,types}.*`.

### Phase D — Fill-in (as time permits)

9. **D1 Editor convergence** — migrate legacy editors (`application-editor`, `statistic-editor`, `survey-editor`, `user-editor`) toward the wp-editor load/save/error pattern. Not a rewrite: extract the shared skeleton (loading/saving/error state + save redirect) into one hook, adopt per editor.
10. **D2 Shell nav guard for dirty editor** — dashboard layout intercepts in-app route change when editor is dirty. Simplest: context flag set by `useWpEditorDocument`, checked in a layout-level `onClick` capture on internal links, or Next `router.events` equivalent (App Router: intercept via `useEffect` on pathname + a pending-navigation pattern — investigate cheapest correct hook). Replace the `ponytail:` comment.
11. **D3 Admin responsive pass** — `dashboard-main` fixed-width overflows mobile. Make sidebar collapsible + main fluid. Check posts/files/gallery at 390px.
12. **D4 Observability floor** — uptime check on `/api/v1/health` (external service of operator's choice — document options), daily backup-success ping (can ride on A2's status marker via a cron `curl`), log rotation config doc. Docs + one script; no in-app monitoring build.
13. **D5 API signature query-binding** — env-only cutover: `BACKEND_API_KEY_ID=build-v1` frontend runtime + matching 64-hex secret backend. Coordinated in maintenance window; verify with signed-read smoke test. No code changes (path exists both sides).

## Notes / Constraints

- Phase B is the only sealed-subsystem work — confined to config defaults, packaging, and deletion of V1 surface after the drill gate. No edits to V2 phase logic.
- A3 must not change installer behavior beyond the recovery file's location; updater test suite (`php artisan test --filter=Updater` or the Feature/Updater dir) is the gate.
- C1: SEO fields already flow through PostResource — confirm before assuming mapper changes.
- D5 is the item 1.1 carried since the first plan; deliberately scheduled last because it's a prod env change, not code.

## Out of Scope

- Updater V2 internal refactors (sealed)
- Frontend state-management libraries (URL state is the ceiling)
- Unifying the three API clients or backend URL suffixes (security boundary)
- API versioning / microservices (single-site deploy)
- In-app APM/monitoring stack (D4 documents external options instead)
- WordPress importer changes (fossilized, untouched)
