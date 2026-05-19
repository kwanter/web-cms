# WordPress-like Post/Page Editor Implementation Plan

> For Hermes: implement via subagent-driven-development or hermes-acp-orchestrator, task-by-task. Do not delete or modify current editors.

Goal: Add a new WordPress/Gutenberg-like post/page editor for Web CMS while keeping the current `PostEditor`, `PageEditor`, and existing routes intact.

Architecture: Build a parallel editor stack under new routes and new components. Existing admin API remains compatible by continuing to persist rendered HTML in `posts.content`; new block JSON/revisions/autosave are additive DB fields/tables. MVP first: WordPress-like shell + block canvas + document sidebar + save/preview/publish. Existing editor remains fallback.

Tech Stack: Next.js 16, React 19, TypeScript, Tailwind/shadcn/radix-ui, TipTap/ProseMirror, @dnd-kit, Laravel 12, Sanctum.

Non-negotiables:
- Do not delete `frontend/src/components/cms/post-editor.tsx`.
- Do not delete `frontend/src/components/cms/page-editor.tsx`.
- Do not change existing `/cms/dashboard/posts/new`, `/posts/[id]/edit`, `/pages/new`, `/pages/[id]/edit` behavior in MVP.
- Add new routes only:
  - `/cms/dashboard/posts/new-wp`
  - `/cms/dashboard/posts/[id]/edit-wp`
  - `/cms/dashboard/pages/new-wp`
  - `/cms/dashboard/pages/[id]/edit-wp`
- Use same backend `admin/posts` and `admin/pages` create/update endpoints initially.
- Store HTML safely in current `content`; add block JSON later as additive migration.

Research summary: WordPress/Gutenberg editor essentials
- Top bar: back, inserter +, undo/redo, list view, save status, preview, publish/update, settings toggle, options menu.
- Canvas: title field first, block content below, empty paragraph prompt “Type / to choose a block”.
- Sidebar: tabs `Post/Page` and `Block`; document settings when doc tab active; block settings when block selected.
- Inserter: blocks, patterns, media.
- Core blocks MVP: paragraph, heading, list, quote, image, gallery/media, embed/video, button, columns, separator, spacer, HTML/code, table later.
- Publish panel: draft/published/scheduled, visibility, slug/permalink, category/tags for posts, featured image, excerpt, page parent/template/order for pages.
- Autosave: visible status, debounce, draft persistence, explicit save/update.
- Preview: signed preview URL using current backend preview endpoints.
- Accessibility: keyboard insert, move up/down fallback, visible focus, ARIA labels, dialogs focus trap.

Current code findings
- Existing routes:
  - `frontend/src/app/cms/dashboard/posts/new/page.tsx` -> `PostEditor`
  - `frontend/src/app/cms/dashboard/posts/[id]/edit/page.tsx` -> `PostEditor postId`
  - `frontend/src/app/cms/dashboard/pages/new/page.tsx` -> `PageEditor`
  - `frontend/src/app/cms/dashboard/pages/[id]/edit/page.tsx` -> `PageEditor pageId`
- Existing editors:
  - `frontend/src/components/cms/post-editor.tsx` large form editor, content HTML, post media/gallery, preview, status/category/featured image.
  - `frontend/src/components/cms/page-editor.tsx` simpler form editor, content HTML, preview.
  - `frontend/src/components/cms/rich-text-editor.tsx` TipTap HTML editor, rich toolbar, media library, image/PDF/attachment flows.
- Existing dependencies already include TipTap and @dnd-kit; avoid new heavy editor dependency for MVP.
- Backend model `Post` sanitizes `content` and `excerpt` on save; currently HTML-first.
- Backend status enum currently `draft|published|scheduled`; no visibility/password/page parent/template/order yet.

Implementation phases

## Phase 0 — Safety baseline

Objective: Freeze current behavior and create a known baseline.

Files:
- Read only: existing editors/routes.
- Create: `docs/plans/wordpress-like-post-page-editor.md`.

Steps:
1. Run `git status --short`.
2. Confirm only expected tracked changes exist.
3. Run frontend build before implementation if needed:
   - `cd frontend && rm -rf .next && bun run build`
4. Run backend focused tests if backend changes start:
   - `cd backend && php artisan test --filter=PostCrudTest`

Acceptance:
- Current editors still route exactly as before.
- No current editor file modified before new editor MVP exists.

## Phase 1 — New route shell, no behavior change

Objective: Add WordPress-like editor routes that render a new shell; current editor untouched.

Create:
- `frontend/src/app/cms/dashboard/posts/new-wp/page.tsx`
- `frontend/src/app/cms/dashboard/posts/[id]/edit-wp/page.tsx`
- `frontend/src/app/cms/dashboard/pages/new-wp/page.tsx`
- `frontend/src/app/cms/dashboard/pages/[id]/edit-wp/page.tsx`
- `frontend/src/components/cms/wp-editor/wp-editor-screen.tsx`
- `frontend/src/components/cms/wp-editor/wp-editor-types.ts`
- `frontend/src/components/cms/wp-editor/wp-editor-topbar.tsx`
- `frontend/src/components/cms/wp-editor/wp-editor-sidebar.tsx`
- `frontend/src/components/cms/wp-editor/wp-editor-canvas.tsx`

Do not modify:
- `post-editor.tsx`
- `page-editor.tsx`
- existing route files.

Core API:
- `WpEditorScreen({ type: 'post' | 'page', id?: number })`

Shell layout:
- Fixed WP-like top bar.
- Center canvas width max ~840px.
- Right sidebar width ~320px.
- Inserter button placeholder.
- Preview/Save/Publish buttons placeholder.

Verification:
- Visit new routes.
- Existing routes still render old editors.
- `bun run lint` passes.

## Phase 2 — Shared document state + API adapter

Objective: Load/create/update posts/pages through current admin API without changing backend.

Create:
- `frontend/src/components/cms/wp-editor/use-wp-editor-document.ts`
- `frontend/src/components/cms/wp-editor/wp-editor-api.ts`

State shape:
```ts
type WpContentType = 'post' | 'page';
type WpStatus = 'draft' | 'published' | 'scheduled';

type WpEditorDocument = {
  id?: number;
  type: WpContentType;
  title: string;
  slug: string;
  excerpt: string;
  contentHtml: string;
  status: WpStatus;
  publishedAt: string | null;
  typeCategory?: string;
  featuredImagePath?: string | null;
  videoUrl?: string | null;
};
```

Rules:
- Load from `admin/posts/{id}` or `admin/pages/{id}`.
- Save to `admin/posts` or `admin/pages` using same payload as old editors.
- Auto-generate slug only until user manually edits slug.
- For new item, save draft first; after create, optionally replace URL to edit-wp route.

Verification:
- New post draft saves.
- New page draft saves.
- Edit existing post/page loads + saves.
- Existing old editor can still edit same item.

## Phase 3 — WordPress-like canvas MVP using existing TipTap

Objective: Implement writing flow that feels like WordPress while reusing existing TipTap capabilities.

Create:
- `frontend/src/components/cms/wp-editor/wp-title-field.tsx`
- `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx`
- `frontend/src/components/cms/wp-editor/wp-inline-toolbar.tsx`
- `frontend/src/components/cms/wp-editor/wp-slash-inserter.tsx`

Implementation:
- Use title field above content.
- Use TipTap editor underneath with minimal WP-like styling.
- Placeholder: “Type / to choose a block”.
- Slash menu inserts/transforms basic blocks:
  - Paragraph
  - Heading 2/3
  - List
  - Quote
  - Image
  - Embed/YouTube
  - Separator
- Keep stored output HTML via `editor.getHTML()`.
- Do not attempt full Gutenberg block JSON yet.

Verification:
- Title Enter focuses editor.
- Slash insert works for MVP blocks.
- Saved content renders in old editor/public page.
- Sanitizer accepts generated HTML.

## Phase 4 — Document settings sidebar

Objective: Add right sidebar like WordPress document tab.

Create:
- `frontend/src/components/cms/wp-editor/sidebar/document-settings.tsx`
- `frontend/src/components/cms/wp-editor/sidebar/post-settings.tsx`
- `frontend/src/components/cms/wp-editor/sidebar/page-settings.tsx`
- `frontend/src/components/cms/wp-editor/sidebar/permalink-panel.tsx`
- `frontend/src/components/cms/wp-editor/sidebar/status-panel.tsx`
- `frontend/src/components/cms/wp-editor/sidebar/featured-image-panel.tsx`
- `frontend/src/components/cms/wp-editor/sidebar/excerpt-panel.tsx`

Post panels MVP:
- Summary/status
- Slug/permalink
- Category (`type_category` existing values)
- Featured image path picker/reuse existing media browser if possible
- Excerpt
- Schedule date (`published_at`)

Page panels MVP:
- Summary/status
- Slug/permalink
- Excerpt
- Schedule date
- Page attributes placeholder: parent/template/order disabled until backend migration.

Verification:
- Changing sidebar fields updates saved payload.
- Scheduled item stores `published_at` same WITA conversion behavior as old editor.

## Phase 5 — Topbar publish/save/preview workflow

Objective: Match WordPress top-right flow.

Create:
- `frontend/src/components/cms/wp-editor/wp-publish-panel.tsx`
- `frontend/src/components/cms/wp-editor/wp-save-status.tsx`
- `frontend/src/components/cms/wp-editor/wp-preview-menu.tsx`

Behavior:
- If new item: `Save draft` creates draft.
- If draft: `Publish` sets `status=published`; `Save draft` preserves draft.
- If published: button text `Update`.
- If scheduled: button text `Schedule`.
- Preview calls existing `adminPreview()` after save/update.
- Show dirty/saving/saved/error state.

Verification:
- Draft save works.
- Publish/update works.
- Preview opens signed URL.
- Old editor sees changes.

## Phase 6 — Inserter + media library polish

Objective: WordPress-like insert block/media UX.

Create:
- `frontend/src/components/cms/wp-editor/inserter/wp-inserter-panel.tsx`
- `frontend/src/components/cms/wp-editor/inserter/block-list.tsx`
- `frontend/src/components/cms/wp-editor/inserter/pattern-list.tsx`
- `frontend/src/components/cms/wp-editor/media/wp-media-modal.tsx`

MVP patterns:
- Court announcement layout.
- News article intro layout.
- Image + caption layout.
- Two-column links layout.
- Call-to-action button layout.

Media:
- Reuse existing `MediaLibraryBrowser` and upload helpers.
- Insert image HTML with alt/caption support.
- Featured image can reuse same modal.

Verification:
- Insert blocks from top + button.
- Slash insert and inserter produce same content.
- Image upload/selection inserts usable image.

## Phase 7 — Autosave MVP

Objective: WordPress-like autosave indicator without risky backend rewrite.

Option A MVP, no backend migration:
- Debounced save only after document already has ID.
- Autosave as draft/update to current post/page endpoint.
- Show “Autosaving…” then “Saved”.
- Avoid autosave for published documents until explicit user confirmation; otherwise can update live content unexpectedly.

Option B preferred, additive backend:
Create migration/table:
- `post_autosaves`
  - id
  - post_id nullable
  - user_id
  - post_type
  - payload json
  - created_at/updated_at

Create endpoints:
- `POST /api/v1/admin/editor/autosaves`
- `GET /api/v1/admin/editor/autosaves/{type}/{id}`
- `DELETE /api/v1/admin/editor/autosaves/{id}`

Recommendation: Start Option A for drafts only; Option B before published-content autosave.

Verification:
- Draft autosaves after debounce.
- Published post does not silently change live content unless explicit Update clicked.

## Phase 8 — Additive block JSON + revisions (later)

Objective: Preserve Gutenberg-like structured content without breaking old HTML renderer.

Backend additive changes:
- Add nullable `editor_blocks` JSON column to `posts` table, OR create `post_editor_documents` table.
- Add `post_revisions` table:
  - post_id
  - user_id
  - title
  - excerpt
  - content
  - editor_blocks json nullable
  - meta json nullable
  - revision_type enum: autosave|manual|publish

Rules:
- Continue writing `content` HTML for public site compatibility.
- Write `editor_blocks` JSON for future block-level editing.
- Revisions created on explicit save/publish, not every keystroke.

Verification:
- Existing public API unchanged.
- Old editor still works with `content`.
- New editor can restore from HTML if blocks missing.

## Phase 9 — Navigation integration / rollout

Objective: Introduce new editor safely.

Options:
1. Add “New WordPress Editor” buttons beside existing New/Edit actions.
2. Add feature flag setting, default old editor.
3. After UAT, switch default routes to new editor, keep old route as “classic editor”.

Do first:
- Add secondary action buttons only; do not replace existing buttons.

Verification:
- Staff can choose old or new editor.
- Existing URLs/bookmarks still work.

Acceptance criteria MVP
- New WordPress-like routes exist and work.
- Existing editor untouched and functional.
- New editor loads/saves posts and pages via current API.
- UI resembles WordPress: top bar, title + canvas, right settings sidebar, preview/publish controls.
- Basic blocks: paragraph, heading, list, quote, image, embed, separator.
- Post settings: status, schedule, slug, category, featured image, excerpt.
- Page settings: status, schedule, slug, excerpt, page attributes placeholder.
- Preview works via existing signed preview endpoints.
- Build/lint pass.

Verification commands
```bash
cd /Users/macbook/Developer/php/web-cms/frontend
bun run lint
rm -rf .next && bun run build

cd /Users/macbook/Developer/php/web-cms/backend
php artisan test --filter=PostCrudTest
php artisan test --filter=PreviewApiTest
./vendor/bin/pint --test app/Http/Controllers/Api/V1/Admin/PostController.php app/Http/Controllers/Api/V1/Admin/PageController.php
```

Risk controls
- Parallel routes prevent regression.
- HTML remains source for public frontend until block JSON is stable.
- Published autosave disabled in MVP to avoid accidental live changes.
- Backend schema changes deferred until editor UX MVP validated.
- Keep page parent/template/order as disabled placeholder until backend support exists.

Suggested first implementation batch
1. Phase 1 route shell.
2. Phase 2 API adapter.
3. Phase 3 title + TipTap canvas.
4. Phase 4 document sidebar.
5. Phase 5 save/publish/preview.

Stop after Batch 1 → browser QA with Playwright/Chrome DevTools → then decide autosave/revisions.
