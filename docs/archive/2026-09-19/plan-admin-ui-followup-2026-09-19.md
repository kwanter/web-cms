# Admin UI Extraction Follow-up (P2) — Implementation Plan

> **For agentic workers:** REQUIRED: Use subagent-per-task execution (recommended) or the plans skill execute mode, task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Continue the admin-UI dedup work on top of the merged-in-branch shared components: migrate the four remaining hand-rolled delete flows (applications, surveys, menus, users) onto `useResourceActions` + `ResourceDeleteDialog`, and deduplicate the rss/youtube feed pages (`formatDateTime`, `SyncStatusCard`).

**Architecture:** The parent plan (archived on this branch at `docs/archive/2026-09-19/plan-admin-ui-extraction-2026-09-19.md`) already shipped `useResourceActions`, `ResourceDeleteDialog`, `AdminListShell` and migrated `pages`/`posts`. This follow-up applies the SAME dialog/actions recipe to four more pages (their larger page chrome stays untouched — shell migration is not in scope here), and extracts the two duplicated feed helpers into shared modules.

**Tech Stack:** React 19, Next.js 16, TypeScript 5, Vitest 5 + Testing Library.

**Sources:** Audit 2026-09-19 P2 deep-dive (delete dialog re-implemented 6×; rss/youtube duplication); parent plan's Out-of-scope list.

## Global Constraints

- Branch: `feature/admin-ui-followup-2026-09-19` **stacked on** `feature/admin-ui-extraction-2026-09-19` (unmerged parent — integration order: parent merges first).
- Behavior-preserving: the ONLY accepted visual change is the shared `ResourceDeleteDialog` styling replacing each page's hand-rolled dialog (same title/description copy per page).
- Follow the parent plan's recipe verbatim for the dialog/actions substitution (read it from the archived path above). Apply the repo's `import/order` rules proactively (type imports last) — this has bitten every prior task.
- Commands from `frontend/`. `npm run lint` must pass in every task before committing.
- Conventional commits; stage specific files only; never touch `.opencode.json`.

## Pre-flight facts (verified 2026-09-19)

- Remaining delete-flow sites: `applications/page.tsx:46,68,211` (`AdminApplication`, text `Hapus Aplikasi`? read file for exact copy), `surveys/page.tsx:45,67,205`, `menus/page.tsx:39,243` (+ add/edit dialogs that STAY), `users/page.tsx:41,63,177` (description uses `deleteTarget?.name`).
- Feed duplication: `rss-feeds/page.tsx:29` + `youtube-feed/page.tsx:30` (`formatDateTime`), `:41` + `:42` (`SyncStatusCard`), `:125` + `:137` (`handleSync` — differs per endpoint; leave inline).
- Shared components available: `frontend/src/hooks/use-resource-actions.ts`, `frontend/src/components/cms/resource-delete-dialog.tsx`.
- Test pattern to mirror: `frontend/src/app/cms/dashboard/posts/page.test.tsx` (mocks next/navigation + use-auth + partial cms-admin-client).

## File Structure

- Modify: `frontend/src/app/cms/dashboard/{applications,surveys,menus,users}/page.tsx`
- Create: `frontend/src/app/cms/dashboard/{applications,surveys,menus,users}/page.test.tsx` (delete-flow regression, 2 tests each)
- Create: `frontend/src/components/cms/sync-status-card.tsx` + `sync-status-card.test.tsx`
- Create: `frontend/src/lib/format-date-time.ts` (verify no existing util first — reuse if one exists)
- Modify: `frontend/src/app/cms/dashboard/{rss-feeds,youtube-feed}/page.tsx`

---

### Task 0: Branch + baseline

```bash
cd "$(git rev-parse --show-toplevel)"
git checkout feature/admin-ui-extraction-2026-09-19
git checkout -b feature/admin-ui-followup-2026-09-19
cd frontend && npm run typecheck && npm run test    # green; record count (expect 490)
```

---

### Task 1: Migrate applications + surveys delete flows

**Files:** 2 pages + 2 new tests

- [ ] **Step 1: Regression tests first (green pre-migration).** For each page create `page.test.tsx` mirroring the posts test: (1) "loads X and renders rows" (mock `adminList`), (2) "deletes through the right endpoint" — open the row's dropdown → `menuitem /hapus/i` → dialog → confirm button → assert `adminDelete("<endpoint>", id)`. Run both files GREEN against the CURRENT pages (behavior contract).
- [ ] **Step 2: Apply the parent plan's recipe** to each page: remove the `deleteTarget`/`deleting` useState pair + `handleDelete`; add `useResourceActions<T>({ basePath: "<admin/applications|admin/surveys>", refetch })`; replace the hand-rolled dialog with `ResourceDeleteDialog` using the page's EXISTING title/description copy (read it from the file) and `open={!!actions.deleteTarget}` / `onCancel` / `onConfirm` / `deleting`.
- [ ] **Step 3: Verify** — both tests still green; `npm run typecheck`; `npm run lint`.
- [ ] **Step 4: Commit** — `refactor(cms): migrate applications/surveys delete flows to shared dialog+actions`.

---

### Task 2: Migrate menus + users delete flows

**Files:** 2 pages + 2 new tests

- [ ] **Step 1: Regression tests first** (same pattern; menus endpoint `admin/menus`, users `admin/users`; users description interpolates `deleteTarget?.name` — assert the dialog shows it).
- [ ] **Step 2: Apply the recipe.** Menus: ONLY the delete block migrates — add/edit dialogs stay untouched. Users: same recipe; keep the page's `canDelete`/role gating if present (read the file).
- [ ] **Step 3: Verify** — tests green; typecheck; lint.
- [ ] **Step 4: Commit** — `refactor(cms): migrate menus/users delete flows to shared dialog+actions`.

---

### Task 3: rss/youtube feed dedup

**Files:** new `sync-status-card.tsx` (+test), new `format-date-time.ts`, 2 pages

- [ ] **Step 1: Check for an existing date util** (`grep -rn "toLocaleDateString\|formatDateTime" src/lib | head`, run from `frontend/`). If a shared formatter exists, reuse it and skip creating a file.
- [ ] **Step 2: Extract `formatDateTime`** — only if Step 1 found no existing helper: read both current implementations (`rss-feeds:29`, `youtube-feed:30`); they are near-identical; create the shared module with the exact body (single source), re-export-free. `src/lib/sipp-utils.ts` already exports `formatDateTime` — prefer importing `@/lib/sipp-utils` over creating a new file.
- [ ] **Step 3: Extract `SyncStatusCard`** — read both implementations (`:41`/`:42`); they differ only in labels/props; create `frontend/src/components/cms/sync-status-card.tsx` with an explicit props interface covering both usages; migrate both pages to import it (their call sites stay otherwise verbatim).
- [ ] **Step 4: Component test** — `sync-status-card.test.tsx`: renders last-sync time from a run, disables the button while `syncing`, fires `onSync`.
- [ ] **Step 5: Verify** — `npm run test -- sync-status-card`, full `npm run test` (existing rss/youtube page tests, if any, stay green), typecheck, lint.
- [ ] **Step 6: Commit** — `refactor(cms): dedupe rss/youtube feed helpers into shared modules`.

---

### Task 4: Full gates + archive

- [ ] **Step 1:** `cd frontend && npm run typecheck && npm run test && npm run lint` (expect baseline + new tests; record actual).
- [ ] **Step 2:** Archive: `cd .. && ops/scripts/archive-plan.sh plan-admin-ui-followup-2026-09-19.md` (the script lives at the repository root, one level above `frontend/`) + commit `docs: archive completed admin UI follow-up plan`.

## Out of scope (next follow-ups, in priority order)

- **Settings family** (`settings`, `accessibility`, `text-to-speech`, `maklumat-pelayanan`): shared load/save hook — needs a read-and-design pass over the four pages first (their shapes diverge more than the list pages).
- **Editors** (`application/survey/statistic/gallery/user` editors): shared resource-form hook — biggest design surface; own plan.
- `AdminListShell` migration of the four pages touched here (dialog/actions only was the point of this plan).
- Consolidating `statistic-delete-dialog.tsx` onto `ResourceDeleteDialog`.

## Self-review

- **Coverage:** both remaining deep-dive clusters addressed: 4 delete-flow sites (T1+T2, each regression-tested pre/post) and the rss/youtube trio (T3 — `formatDateTime` + `SyncStatusCard`; `handleSync` stays inline with rationale). Gates + archive in T4. Deferred items listed with reasons.
- **Placeholders:** none — the migration recipe is the parent plan's (archived, verbatim), the test pattern is a named existing file, and the two "read the file" steps are for copy/labels that must not change.
- **Type consistency:** `useResourceActions<AdminApplication|AdminSurvey|AdminMenu|AdminUser>` generics match each page's item type; `ResourceDeleteDialog` props match the parent component's interface; `SyncStatusCard` props are defined to cover both current call sites.
