# Ponytail Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Delete ~2,850 lines of verified-dead frontend components and 20 unused dependencies, plus 4 backend redundancies, with zero behavior change.

**Architecture:** Pure deletion + two micro-refactors (barrel collapse, helper inline). No new code paths. Every "dead" claim was verified by zero references across `src`, `import()` dynamic imports, and test files before this plan was written.

**Tech Stack:** Laravel 12 / PHP 8.3, Next.js 16 / TypeScript 5, Bun 1.3+, Vitest 3, PHPUnit 11.

**Source audit:** session ponytail-audit, 2026-08-16. Out of scope by repo decision: `packages/updater/` (sealed), `backend/app/Support/Imports/WordPress*` (gated fossil).

---

## Guardrails (read first)

- Never `git add -A` — the working tree already has unrelated deletions (`.claude/*.original.md`) and an untracked `backend/public==` dir. Stage exact paths only.
- Do NOT run `php artisan serve` or `php artisan optimize:clear` (AGENTS.md Gotchas). Use `composer test` which runs preflight + suite.
- `composer remove` triggers `post-autoload-dump` → `filament:upgrade` runs. Expected, not an error.
- Frontend lockfile: any `package.json` edit must be followed by `bun install` (or `bun remove`, which regenerates `bun.lock` itself). CI enforces `--frozen-lockfile`.
- All frontend commands run from `frontend/`, all backend commands from `backend/`.

## File Structure (what changes)

- Delete: 20 component files (Task 1), 1 PHP class (Task 3), `frontend/src/lib/cms-admin/index.ts` (Task 6), `frontend/src/lib/collection-utils.ts` + test (Task 7), empty dir `frontend/src/lib/fixtures/` (Task 1).
- Modify: `frontend/package.json` + `bun.lock` (Task 2), `backend/composer.json` + `composer.lock` (Task 4), `backend/app/Providers/AppServiceProvider.php` (Task 5), `frontend/src/lib/cms-admin-client.ts` (Task 6), `frontend/src/components/cms/collection-media-grid-item.tsx` (Task 7).

---

### Task 1: Delete 20 dead frontend components

All verified: zero imports anywhere (including dynamic `import()` and tests). `rss-widget.tsx` is NOT the live `rss-sidebar-widget.tsx`; `ui/tooltip.tsx` is NOT recharts' `Tooltip`.

**Files:**
- Delete: `frontend/src/components/ui/tooltip.tsx`
- Delete: `frontend/src/components/sidebar-info-slider.tsx`
- Delete: `frontend/src/components/rss-widget.tsx`
- Delete: `frontend/src/components/cms/collection-selector.tsx`
- Delete: `frontend/src/components/cms/quick-actions-dropdown.tsx`
- Delete: `frontend/src/components/cms/file-details-panel.tsx`
- Delete: `frontend/src/components/cms/trash-header.tsx`
- Delete: `frontend/src/components/cms/hover-preview-card.tsx`
- Delete: `frontend/src/components/cms/advanced-filters.tsx`
- Delete: `frontend/src/components/cms/bulk-actions-bar.tsx`
- Delete: `frontend/src/components/cms/attachment-dialog.tsx`
- Delete: `frontend/src/components/cms/batch-rename-modal.tsx`
- Delete: `frontend/src/components/cms/pdf-embed-dialog.tsx`
- Delete: `frontend/src/components/cms/image-resize-dialog.tsx`
- Delete: `frontend/src/components/cms/image-alt-dialog.tsx`
- Delete: `frontend/src/components/cms/image-replace-dialog.tsx`
- Delete: `frontend/src/components/cms/image-editor-modal.tsx`
- Delete: `frontend/src/components/cms/image-crop-dialog.tsx`
- Delete: `frontend/src/components/cms/wp-editor/wp-save-status.tsx`
- Delete: `frontend/src/components/cms/wp-editor/wp-publish-panel.tsx`
- Delete (untracked, local only): empty dir `frontend/src/lib/fixtures/`

- [ ] **Step 1: Delete the files**

```bash
cd frontend
git rm src/components/ui/tooltip.tsx \
  src/components/sidebar-info-slider.tsx \
  src/components/rss-widget.tsx \
  src/components/cms/collection-selector.tsx \
  src/components/cms/quick-actions-dropdown.tsx \
  src/components/cms/file-details-panel.tsx \
  src/components/cms/trash-header.tsx \
  src/components/cms/hover-preview-card.tsx \
  src/components/cms/advanced-filters.tsx \
  src/components/cms/bulk-actions-bar.tsx \
  src/components/cms/attachment-dialog.tsx \
  src/components/cms/batch-rename-modal.tsx \
  src/components/cms/pdf-embed-dialog.tsx \
  src/components/cms/image-resize-dialog.tsx \
  src/components/cms/image-alt-dialog.tsx \
  src/components/cms/image-replace-dialog.tsx \
  src/components/cms/image-editor-modal.tsx \
  src/components/cms/image-crop-dialog.tsx \
  src/components/cms/wp-editor/wp-save-status.tsx \
  src/components/cms/wp-editor/wp-publish-panel.tsx
rmdir src/lib/fixtures
```

- [ ] **Step 2: Prove nothing broke**

Run: `bun run typecheck && bun run test && bun run lint`
Expected: all PASS. A typecheck failure naming a deleted file = a missed importer; check whether that importer is itself dead (delete it too, re-verify) or restore the component and note it in the commit message.

- [ ] **Step 3: Commit**

```bash
git add -u src/components src/lib
git commit -m "chore: delete 20 unreferenced components (~2.7k LOC)

Zero static, dynamic, and test imports found in ponytail audit 2026-08-16.
rss-widget.tsx superseded by rss-sidebar-widget.tsx; ui/tooltip unused
(recharts Tooltip is unrelated)."
```

### Task 2: Remove 18 unused frontend dependencies

Sole importers of `dompurify`, `react-easy-crop`, `react-image-crop` were deleted in Task 1. The 11 TipTap extensions + `lowlight` have zero src imports (StarterKit v3 bundles what the editor uses). `isomorphic-dompurify`, `@jridgewell/gen-mapping`, `react-is` were never imported.

Kept on purpose: `sanitize-html` + `@types/sanitize-html` (live in `lib/sanitize-html.ts`), `@tiptap/extension-image|text-align|table*|youtube|placeholder`, `tiptap-extension-resize-image` (peers: core, extension-image, pm — all kept), `@tiptap/pm`, `sharp`, `recharts`, `@dnd-kit/*`, `sonner`, `next-themes`.

**Files:**
- Modify: `frontend/package.json`, `frontend/bun.lock` (both via `bun remove`)

- [ ] **Step 1: Remove**

```bash
cd frontend
bun remove dompurify isomorphic-dompurify @jridgewell/gen-mapping react-is \
  react-easy-crop react-image-crop lowlight \
  @tiptap/extension-character-count @tiptap/extension-code-block-lowlight \
  @tiptap/extension-color @tiptap/extension-highlight @tiptap/extension-link \
  @tiptap/extension-subscript @tiptap/extension-superscript \
  @tiptap/extension-task-item @tiptap/extension-task-list \
  @tiptap/extension-typography @tiptap/extension-underline
```

- [ ] **Step 2: Prove nothing broke**

Run: `bun run typecheck && bun run test && bun run lint`
Expected: all PASS. If `tiptap-extension-resize-image` or StarterKit complains about a missing peer, reinstall that one package — note it in the commit message.

- [ ] **Step 3: Commit**

```bash
git add package.json bun.lock
git commit -m "chore: remove 18 unused frontend dependencies

dompurify/react-easy-crop/react-image-crop importers deleted in prior
commit; 11 tiptap extensions + lowlight never imported; isomorphic-
dompurify, gen-mapping, react-is unused since install."
```

### Task 3: Delete dead RichEditorToolbar

Zero references: no `->toolbar()` call, no import, no Filament default-file override anywhere in `backend/`.

**Files:**
- Delete: `backend/app/Filament/Support/RichEditorToolbar.php`

- [ ] **Step 1: Delete and verify**

```bash
cd backend
git rm app/Filament/Support/RichEditorToolbar.php
grep -rn "RichEditorToolbar" app routes tests config
```
Expected: grep exits 1 (no matches). Any match = restore (`git checkout HEAD -- app/Filament/Support/RichEditorToolbar.php`) and wire that caller or skip this task.

- [ ] **Step 2: Commit**

```bash
git commit -m "chore: delete unreferenced RichEditorToolbar"
```

### Task 4: Remove doctrine/dbal and laravel/sail

Laravel 11+ runs `->change()` natively; dbal has zero code references. Sail: no docker-compose.yml, no references in app/routes/ops/CI.

**Files:**
- Modify: `backend/composer.json`, `backend/composer.lock` (both via `composer remove`)

- [ ] **Step 1: Remove**

```bash
cd backend
composer remove doctrine/dbal
composer remove --dev laravel/sail
```
Expected: post-autoload-dump runs `artisan package:discover` + `artisan filament:upgrade` — normal.

- [ ] **Step 2: Prove the change() migration still runs**

```bash
composer test
```
Expected: PASS. The suite migrates SQLite in-memory, which executes `2026_04_08_145631_expand_rss_item_url_columns.php` (the only `->change()` user). A failure there = restore dbal and skip its removal.

- [ ] **Step 3: Commit**

```bash
git add composer.json composer.lock
git commit -m "chore: drop doctrine/dbal and laravel/sail

Laravel 11+ handles ->change() natively (verified by SQLite migration
in composer test); sail unused — no compose file, no CI/app refs."
```

### Task 5: Drop 9 redundant Gate::policy registrations

Every policy already sits at the auto-discovery convention `App\Models\X` → `App\Policies\XPolicy` (verified for all 9: MediaFile, GalleryItem, Post, Menu, User, Application, Survey, CaseStatistic, Collection). Keep `Gate::define('manage-*')` — that block stays.

**Files:**
- Modify: `backend/app/Providers/AppServiceProvider.php` (lines ~110-119 and the 9 policy imports)

- [ ] **Step 1: Delete the 9 Gate::policy lines**

Remove exactly:
```php
        Gate::policy(MediaFile::class, MediaFilePolicy::class);
        Gate::policy(GalleryItem::class, GalleryItemPolicy::class);
        Gate::policy(Post::class, PostPolicy::class);
        Gate::policy(Menu::class, MenuPolicy::class);
        Gate::policy(User::class, UserPolicy::class);
        Gate::policy(Application::class, ApplicationPolicy::class);
        Gate::policy(Survey::class, SurveyPolicy::class);
        Gate::policy(CaseStatistic::class, CaseStatisticPolicy::class);
        Gate::policy(Collection::class, CollectionPolicy::class);
```
Keep `use Illuminate\Support\Facades\Gate;` (`Gate::define` still uses it) and the two `Gate::define('manage-*')` calls.

- [ ] **Step 2: Delete the 9 now-unused imports**

Remove:
```php
use App\Policies\ApplicationPolicy;
use App\Policies\CaseStatisticPolicy;
use App\Policies\CollectionPolicy;
use App\Policies\GalleryItemPolicy;
use App\Policies\MediaFilePolicy;
use App\Policies\MenuPolicy;
use App\Policies\PostPolicy;
use App\Policies\SurveyPolicy;
use App\Policies\UserPolicy;
```

- [ ] **Step 3: Prove policies still resolve**

```bash
cd backend
php artisan test --filter=Policy
./vendor/bin/pint app/Providers/AppServiceProvider.php
./vendor/bin/phpstan analyse
```
Expected: `CollectionPolicyTest`, `MediaFilePolicyEnhancedTest`, and any other policy filter matches PASS; pint clean; phpstan clean (unused-import errors gone).

- [ ] **Step 4: Commit**

```bash
git add app/Providers/AppServiceProvider.php
git commit -m "refactor: rely on policy auto-discovery

All 9 policies follow the App\Models\X -> App\Policies\XPolicy
convention; explicit Gate::policy calls were redundant."
```

### Task 6: Collapse the double barrel

`cms-admin-client.ts` → `cms-admin/index.ts` → domain files is two hops. Inline index.ts into cms-admin-client.ts (only consumer), delete index.ts. `cms-admin/core.test.ts` imports `@/lib/cms-admin/core` directly — unaffected.

**Files:**
- Modify: `frontend/src/lib/cms-admin-client.ts` (full replacement below)
- Delete: `frontend/src/lib/cms-admin/index.ts`

- [ ] **Step 1: Replace cms-admin-client.ts with the merged barrel**

New full content of `frontend/src/lib/cms-admin-client.ts`:
```ts
/**
 * cms-admin-client.ts — admin client barrel.
 *
 * Re-exports the full public surface so consumers keep importing from
 * `@/lib/cms-admin-client` unchanged.
 *
 * `./cms-admin/core` uses an enumerated re-export instead of `export *`
 * because it also exports `ADMIN_API_BASE` (and other internals) for
 * sibling use — those were module-private in the original file and must
 * NOT become part of the public API. Every other sub-module contains only
 * originally-public exports, so `export *` is safe for them.
 */
export {
  csrfPromise,
  ensureCsrfToken,
  getCsrfTokenFromCookie,
  AdminApiError,
  ValidationError,
  adminRequest,
  adminFormRequest,
  adminBlobRequest,
  setUnauthorizedHandler,
  resolveAdminAssetUrl,
  logout,
} from "./cms-admin/core";

export * from "./cms-admin/auth";
export * from "./cms-admin/audit-logs";
export * from "./cms-admin/crud";
export * from "./cms-admin/uploads";
export * from "./cms-admin/sipp";
export * from "./cms-admin/rss";
export * from "./cms-admin/statistics";
export * from "./cms-admin/media";
export * from "./cms-admin/collections";
export * from "./cms-admin/gallery";
export * from "./cms-admin/system-updates";
export * from "./cms-admin/wordpress-import";
export * from "./cms-admin/visitors";
```

- [ ] **Step 2: Delete the old index and verify**

```bash
cd frontend
git rm src/lib/cms-admin/index.ts
bun run typecheck && bun run test
```
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/lib/cms-admin-client.ts
git commit -m "refactor: collapse cms-admin double barrel

index.ts had one consumer; its re-exports now live in cms-admin-client.ts
with paths adjusted."
```

### Task 7: Inline getMediaIcon, delete collection-utils

Two files for one 5-line emoji picker with a single caller.

**Files:**
- Modify: `frontend/src/components/cms/collection-media-grid-item.tsx`
- Delete: `frontend/src/lib/collection-utils.ts`, `frontend/src/lib/collection-utils.test.ts`

- [ ] **Step 1: Replace the import with the inline function**

In `frontend/src/components/cms/collection-media-grid-item.tsx`, delete line 7:
```ts
import { getMediaIcon } from "@/lib/collection-utils";
```
and add after the remaining imports:
```ts
function getMediaIcon(file: AdminMediaFile): string {
  if (file.mime_type.startsWith("video/")) return "🎬";
  if (file.mime_type === "application/pdf") return "📄";
  return "📎";
}
```
(`AdminMediaFile` is already imported by this file; if not, add `import type { AdminMediaFile } from "@/lib/cms-admin-types";`.)

- [ ] **Step 2: Delete the old files and verify**

```bash
cd frontend
git rm src/lib/collection-utils.ts src/lib/collection-utils.test.ts
bun run typecheck && bun run test
```
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/components/cms/collection-media-grid-item.tsx
git commit -m "refactor: inline getMediaIcon into its only caller

Trivial 5-line emoji picker; not worth its own module + test."
```

### Task 8: Full final verification

- [ ] **Step 1: Backend**

```bash
cd backend && composer test && ./vendor/bin/phpstan analyse && ./vendor/bin/pint --test
```
Expected: suite PASS, phpstan clean, pint clean.

- [ ] **Step 2: Frontend**

```bash
cd frontend && bun run typecheck && bun run lint && bun run test && bun run build:validation
```
Expected: all PASS; build completes (`CI_ALLOW_EMPTY_CMS_PRERENDER=1` is set by the script — validation-only, never release).

- [ ] **Step 3: Confirm the cut**

```bash
cd frontend && git diff master --stat | tail -3
```
Expected: net deletion on the order of -2,800 lines.

- [ ] **Step 4: Update docs index**

In `docs/INDEX.md` "Archives" section, no entry needed (dated audits only). Skip unless the team convention adds plan-completion notes. Archive this plan per convention when done:
```bash
bash ops/scripts/archive-plan.sh plan-ponytail-cleanup-2026-08-16.md
```

---

## Rollback

Each task is one commit. `git revert <sha>` per task; deps come back with the lockfile.
