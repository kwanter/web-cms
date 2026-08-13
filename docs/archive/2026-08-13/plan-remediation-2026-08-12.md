# Plan: Remediation of Architecture Review Findings 2–12

**Date:** 2026-08-12
**Status:** DRAFT — pending review and confirmation
**Predecessor:** `plan-remediation-2026-08-09.md` (security) + audit report; items 1–10 of the original audit are landed.

## Objective

Resolve the twelve remaining architecture-review findings. Problem 1 (prod secrets on dev machine) is explicitly **out of scope** — it requires the user's prod access and secret rotation. This plan covers problems 2–12, grouped into four phases ordered by risk and dependency.

## Phases

### Phase A — Quick wins (small, low risk)

**A1 (Problem 9): Archive doc sprawl**
- Move root `plan-*.md` (5 files) and `docs/plan*.md` (14 files) into `docs/archive/2026-08-12/` — one-off debugging/planning sessions, superseded.
- Update `docs/INDEX.md` to link the archive.
- Keep in place: `plan-audit-2026-08-09.md`, `plan-remediation-2026-08-09.md` (superseded by this file — move to archive too), `docs/audit-*/`.

**A2 (Problem 8): Migrate seed data out of migrations**
- The 5 seed-carrying migrations (`seed_maklumat_image_settings`, `seed_ketua_greeting_settings`, `normalize_ketua_greeting_widget_defaults`, `add_accessibility_tts_settings`, `seed_pengantar_ketua_page`) have their `up()` data moved into a dedicated seeder (`DatabaseSeeder` or a `SettingsSeeder`).
- The migrations keep only structural changes; `down()` drops the columns/tables cleanly.
- Note: existing deployed DBs already ran the old migrations — the seeder must be **idempotent** (`updateOrCreate` keyed on setting key) and the old migrations left as no-ops that don't duplicate on fresh installs.

**A3 (Problem 10): Rebuild graphify graph**
- Run `/graphify . --update` (or full rebuild) so the graph reflects today's Filament resource deletion and controller refactor.

**A4 (Problem 11): server.js version-lock note**
- Add a checklist note to `ops/UPDATE-SYSTEM.md`: `frontend/server.js` inlines nextConfig as a JSON literal and calls `next/dist/server/lib/start-server` directly — verify signature on every Next.js major upgrade.

**A5 (Problem 3): Gate PHPStan in CI**
- Add a `phpstan analyse` step to `.github/workflows/backend.yml` (currently phpunit + pint only).
- Run at the existing config + baseline level first so the 161 existing errors don't block; the gate catches **new** errors.
- Follow-up (separate): chip the top error clusters (Eloquent magic-property noise) to drive the baseline down.

### Phase B — Deletions (medium, mechanical)

**B1 (Problem 4): Consolidate to a single editor** — also resolves **Problem 12**
- Verified: `posts/new` and `posts/new-wp` are byte-identical (`WpEditorScreen`); `posts/[id]/edit` and `edit-wp` likewise. `-classic` variants render the legacy `PostEditor`/`PageEditor`.
- Delete the 8 redundant routes: `posts/{new-wp,new-classic}`, `posts/[id]/{edit-wp,edit-classic}`, `pages/{new-wp,new-classic}`, `pages/[id]/{edit-wp,edit-classic}`.
- Verify no remaining imports of `post-editor.tsx` / `page-editor.tsx` (grep `components/cms/post-editor`, `page-editor`), then delete both god components.
- Delete classic-only API helpers in `cms-admin/*` if orphaned after the deletion (e.g. temp-draft helpers used only by the classic editor) — verify first.
- Keep `gallery-editor.tsx` (gallery is a separate entity, not folded into #4).

**B2 (Problem 5): Remove the legacy XML WordPress importer**
- Verify `wordpress:import` (legacy XML `WordPressImporter.php`) is not referenced by `ops/MIGRATION-REHEARSAL.md` or any runbook; confirm the REST pipeline (`wordpress:import-rest`) is the active path.
- Delete `backend/app/Support/Imports/WordPressImporter.php` + its tests; remove the `wordpress:import` console command.
- Keep `WordPressRestImporter` facade + collaborators (actively used).

### Phase C — Structural (large, sequenced)

**C1 (Problem 2): Migrate JSON taxonomy to relational tables**
1. Migrations: `categories`, `tags`, `post_category`, `post_tag` (+ unique constraints, FKs, cascade).
2. Backfill migration: parse `categories_json`/`tags_json` per post, `firstOrCreate` the rows, link pivots.
3. `Post` model: add `BelongsToMany` relations + helper accessors. **Prerequisite per AGENTS.md**: the JSON columns stay in place until the relational path is verified.
4. Update the only writer (`WordPressPostImporter`) to write both JSON (backward-compat) and relational rows during a transition window.
5. Update the public API wire shape only if the frontend needs taxonomy querying; pin with existing contract tests (`PublicPostContractTest`).
6. Final step (separate PR): drop the JSON columns once the frontend and importer no longer read them.

**C2 (Problem 7): Generate frontend types from OpenAPI** — **SCOPE ADJUSTED after verification.**
- Verified blocker: `storage/api-specs/openapi.json` (Scramble export) is documentation-grade, not codegen-grade. `openapi-typescript` output confirms: `PostResource.id` becomes `string` (frontend uses `number`), `Post`/`MediaFile` schemas collide to `string[]` garbage, and public wire shapes (`PublicPostResource` etc.) have no schemas. Wiring codegen now would produce types strictly worse than the hand-maintained mirror.
- **Deferred.** Required spec work before codegen is viable: annotate API resources/models for `int` id typing, fix Scramble schema collisions, document public response schemas (or switch to explicit `@return` on public controllers). The existing contract tests (`backend/tests/Feature/Api/V1/Contract/`) + the CI "API spec drift check" remain the wire-shape pin.
- No dependency added, no half-wired generated artifact committed.

### Phase D — Ownership (documentation)

**D1 (Problem 6): Document updater V2 ownership decision**
- Add an ADR-style section to `ops/UPDATE-SYSTEM.md`: V2 (~11.8k LOC) is **committed, owned infrastructure**; V1 is retired (gate landed); no new parallel deployment paths; protocol-2 packages only.
- Add a maintenance rule: any V2 change requires the `FrontendOperationService` + `ReconcilePhase` + `NonceAuthority` triad tests to stay green (they already exist).

## Affected Areas

| Area | Phase |
|------|-------|
| `docs/` + root `plan-*.md` | A1 |
| `backend/database/migrations/` + `database/seeders/` | A2, C1 |
| `graphify-out/` | A3 |
| `ops/UPDATE-SYSTEM.md` | A4, D1 |
| `.github/workflows/backend.yml` + `backend/phpstan*` | A5 |
| `frontend/src/app/cms/dashboard/{posts,pages}/` + `components/cms/{post-editor,page-editor}.tsx` + `lib/cms-admin/*` | B1 |
| `backend/app/Support/Imports/WordPressImporter.php` + Console commands + tests | B2 |
| `backend/app/Models/Post.php` + `WordPressPostImporter` + public API + contract tests | C1 |
| `backend/storage/api-specs/` + `frontend/src/lib/cms-types.ts` + `frontend/package.json` | C2 |

## Verification per phase

- **A:** full backend suite (`php -d memory_limit=1G vendor/bin/phpunit`) + pint; frontend typecheck/lint/test; `bun run build` after A3.
- **B:** frontend typecheck/lint/test + build; backend suite after B2; manual smoke: create/edit a post and a page through the surviving editor route.
- **C1:** migration runs on a copy of prod-shaped data; contract tests green; WP import dry-run still writes both JSON + relational.
- **C2:** `bun run types:generate` produces a spec-derived mirror; typecheck green; contract tests still pin the wire shape.
- **D:** no code — doc review only.

## Notes / Constraints

- **Ordering:** B1 before C2 is not required, but B1 before any type-codegen work avoids regenerating types for deleted classic-editor helpers. C1 and C2 are independent.
- **C1 risk:** the JSON columns are pinned by `PublicPostContractTest` + `PublicWireShapeSnapshotTest` — changing the wire shape is a contract change; keep JSON columns until the last step.
- **B1 risk:** `createTempDraft` + temp-draft preview flows may be used by the WP editor or public previews — verify before deleting.
- **A2 risk:** seeder idempotency on prod (already-migrated) DBs.
- Problem 6 deliberately gets no code change — the gate from the prior remediation is the action; this phase only documents the decision.

## Out of Scope

- **Problem 1** (prod secret rotation) — requires user's prod access; tracked separately.
- Updater V2 rewrite/simplification — ownership decision documented, not executed.
- Taxonomy wire-shape redesign beyond what C1 requires.
- Filament removal of remaining pages (CutoverControl/SiteSettings stay).
