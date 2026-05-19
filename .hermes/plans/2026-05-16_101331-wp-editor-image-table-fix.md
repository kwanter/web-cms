# WP Editor Image + Advanced Table Fix Implementation Plan

> For Hermes: use subagent-driven-development or focused direct impl after approval. Plan-only turn; do not implement yet.

Goal: make WordPress-like post/page editor image insert reliable, reload-safe, Media Library-aware; add advanced table editing for posts + pages.

Architecture: keep current WP editor routes/components. Fix at 4 layers: TipTap UI commands, media upload/library integration, sanitizer/persistence, CSS/browser verification. Preserve classic editor fallback routes.

Tech stack: Next.js 16, React 19, TipTap 3, shadcn/ui, Laravel 12, HTMLPurifier, Sanctum admin API.

Current context / evidence:
- Repo verified: `/Users/macbook/Developer/php/web-cms`.
- Working tree already contains WP editor changes + prior plans/tests; must not overwrite blindly.
- `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx` has TipTap table extensions + `insertImage()` via HTML insert.
- `frontend/src/components/cms/wp-editor/wp-inline-toolbar.tsx` has basic insert table + add row/column/delete table only.
- `frontend/src/components/cms/wp-editor/wp-media-insert-dialog.tsx` + gallery dialog already use `MediaLibraryBrowser`.
- Backend `backend/config/purifier.php` has `post-content` purifier profile incl figure/table-related support; verify full allowlist before changing.
- Qdrant currently points to Antrian collection, not Web CMS → not reliable for this repo; use local graph/Serena/search fallback.

Non-negotiables:
- Plan first; implement only after user approval.
- Do not delete classic editors.
- Posts + pages both use same fixed editor behavior.
- Do not bypass sanitizer.
- Advanced table = practical WordPress-like controls, not raw HTML editing only.
- Image insert must support upload, Media Library select, URL, alt, caption; must save/reload.

---

## Task 1: Baseline inspect exact current editor state

Objective: map current implementation before patching; avoid duplicate work.

Files:
- Inspect: `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx`
- Inspect: `frontend/src/components/cms/wp-editor/wp-inline-toolbar.tsx`
- Inspect: `frontend/src/components/cms/wp-editor/wp-media-insert-dialog.tsx`
- Inspect: `frontend/src/components/cms/wp-editor/wp-gallery-insert-dialog.tsx`
- Inspect: `frontend/src/lib/cms-admin-client.ts`
- Inspect: `backend/app/Http/Controllers/Api/V1/Admin/UploadController.php`
- Inspect: `backend/config/purifier.php`
- Inspect: `backend/tests/Feature/WpEditorContentPersistenceTest.php`

Steps:
1. Use graph/Serena first if available; fallback to targeted `read_file`.
2. Record current image HTML shape (`figure`, `img`, `figcaption`, classes).
3. Record current table extension config + toolbar controls.
4. Record admin upload response shape: raw media vs `{ data }`.
5. Record purifier allowed attrs for `img`, `figure`, `table`, `th`, `td`.
6. Check existing tests coverage.

Verification:
- Produce short note: already implemented vs missing.

---

## Task 2: Add failing backend persistence tests for image + advanced table attrs

Objective: prove saved post/page rich HTML survives sanitizer.

Files:
- Modify: `backend/tests/Feature/WpEditorContentPersistenceTest.php`
- Maybe modify: `backend/config/purifier.php` later only if tests fail due stripping.

Test cases:
1. Post content preserves image figure:
   - `<figure class="wp-block-image size-large">`
   - `<img src="/storage/media/test.jpg" alt="Alt" title="Title" width="640" height="480" class="wp-image-1" />`
   - `<figcaption>Caption</figcaption>`
2. Page content preserves same image HTML.
3. Post content preserves advanced table:
   - `<table class="wp-block-table is-style-stripes" style="width:100%">`
   - `<caption>Caption</caption>`
   - `<thead><tr><th colspan="2" rowspan="1" style="text-align:center">Head</th></tr></thead>`
   - `<tbody><tr><td colspan="1" rowspan="2">Cell</td></tr></tbody>`
4. Unsafe content stripped:
   - `<script>` removed
   - `onerror` attr removed
   - `javascript:` URLs removed

Run:
```bash
cd /Users/macbook/Developer/php/web-cms/backend
php artisan test --filter=WpEditorContentPersistenceTest
```
Expected first run: fail only if sanitizer missing required tags/attrs.

---

## Task 3: Fix backend sanitizer allowlist narrowly

Objective: allow editor features; keep XSS protections.

Files:
- Modify: `backend/config/purifier.php`

Allowed tags/attrs target:
- `figure[class|style]`
- `figcaption[class|style]`
- `img[src|alt|title|width|height|class|style]`
- `table[class|style|width|height]`
- `caption[class|style]`
- `colgroup[class|style]`
- `col[class|style|span|width]`
- `thead[class|style]`, `tbody[class|style]`, `tfoot[class|style]`
- `tr[class|style]`
- `th[class|style|colspan|rowspan|width|height]`
- `td[class|style|colspan|rowspan|width|height]`

Do NOT add:
- event attrs (`onclick`, `onerror`)
- unrestricted `loading` unless verified by HTMLPurifier
- arbitrary JS URLs

Verification:
```bash
cd /Users/macbook/Developer/php/web-cms/backend
php artisan test --filter=WpEditorContentPersistenceTest
./vendor/bin/pint --test config/purifier.php tests/Feature/WpEditorContentPersistenceTest.php
php artisan config:clear && php artisan route:cache
```

---

## Task 4: Normalize upload response + Media Library persistence

Objective: editor-uploaded images appear in Media Library and insert URL consistently.

Files:
- Modify: `backend/app/Http/Controllers/Api/V1/Admin/UploadController.php`
- Modify: `backend/app/Http/Resources/Api/V1/Admin/MediaFileResource.php`
- Modify: `frontend/src/lib/cms-admin-client.ts`
- Test: `backend/tests/Feature/WpEditorContentPersistenceTest.php` or dedicated upload test.

Required behavior:
- `POST /api/v1/admin/uploads/image` stores file.
- Creates `media_files` DB row with mime, size, path/url, alt/default metadata.
- Returns consistent payload consumable by frontend: prefer `{ data: AdminMediaFile }`.
- Frontend `adminUploadImage(file)` returns normalized `AdminMediaFile`, handling either raw or `{ data }` defensively.

Verification:
```bash
cd /Users/macbook/Developer/php/web-cms/backend
php artisan test --filter='WpEditorContentPersistenceTest|MediaFileUploadMetadataTest'

cd /Users/macbook/Developer/php/web-cms/frontend
bunx eslint src/lib/cms-admin-client.ts
```

---

## Task 5: Make image insert dialog robust

Objective: image insert works via Upload, Media Library, URL; with alt/caption; in posts/pages; unsaved docs included.

Files:
- Modify: `frontend/src/components/cms/wp-editor/wp-media-insert-dialog.tsx`
- Modify: `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx`
- Maybe modify: `frontend/src/components/cms/media-library-browser.tsx`

UX requirements:
- Tabs: Upload | Media Library | URL.
- Upload tab:
  - file input accepts image only
  - upload progress/loading state
  - error display
  - after upload, preview + insert button
- Media Library tab:
  - filter image
  - selected media preview
  - insert selected
- URL tab:
  - URL input
  - alt text
  - optional caption
- Insert output:
```html
<figure class="wp-block-image">
  <img src="..." alt="..." />
  <figcaption>...</figcaption>
</figure>
```
- If no caption: insert only `img` inside figure or standalone figure; must not create empty junk.
- Ensure `resolveAdminAssetUrl()` used for stored paths.
- Close dialog only after successful insert.

Verification:
```bash
cd /Users/macbook/Developer/php/web-cms/frontend
bunx eslint src/components/cms/wp-editor/wp-media-insert-dialog.tsx src/components/cms/wp-editor/wp-block-canvas.tsx
```

---

## Task 6: Add advanced table controls

Objective: table editing beyond basic insert/add/delete.

Files:
- Modify: `frontend/src/components/cms/wp-editor/wp-inline-toolbar.tsx`
- Create/modify optional: `frontend/src/components/cms/wp-editor/wp-table-toolbar.tsx`
- Modify maybe: `frontend/src/components/cms/wp-editor/wp-slash-inserter.tsx`
- Modify: `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx`

Controls to implement:
- Insert table with configurable rows/cols/header row.
- Add row before/after.
- Delete row.
- Add column before/after.
- Delete column.
- Toggle header row.
- Toggle header column.
- Merge cells.
- Split cell.
- Set/unset cell background color (simple choices: none, gray, yellow, blue).
- Text align in cell: left/center/right.
- Delete table.

TipTap commands likely:
```ts
insertTable({ rows, cols, withHeaderRow })
addRowBefore()
addRowAfter()
deleteRow()
addColumnBefore()
addColumnAfter()
deleteColumn()
toggleHeaderRow()
toggleHeaderColumn()
mergeCells()
splitCell()
setCellAttribute("backgroundColor", value)
setTextAlign("center")
deleteTable()
```

UI rules:
- Show compact table toolbar only when `editor.isActive("table")`.
- Disable buttons when command unavailable if possible using `editor.can()`.
- Keep main toolbar uncluttered; use dropdown/popover for table ops.
- Add labels/tooltips in Indonesian or simple English; consistent with current UI.

Verification:
```bash
cd /Users/macbook/Developer/php/web-cms/frontend
bunx eslint src/components/cms/wp-editor/wp-inline-toolbar.tsx src/components/cms/wp-editor/wp-block-canvas.tsx
```

---

## Task 7: Fix table visual rendering in editor + public article body

Objective: table borders/cell selection/resize handles visible after insert + reload.

Files:
- Modify: `frontend/src/app/globals.css`
- Maybe modify: `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx` to ensure `.wp-editor-canvas` class.

CSS target:
- `.wp-editor-canvas table`
- `.wp-editor-canvas th, .wp-editor-canvas td`
- `.wp-editor-canvas th`
- `.wp-editor-canvas .selectedCell`
- `.wp-editor-canvas .column-resize-handle`
- `.article-body table`
- `.article-body th, .article-body td`
- `.article-body th`
- `.article-body .wp-block-table.is-style-stripes tbody tr:nth-child(odd)`

Verification:
- Browser: inserted table shows borders in editor.
- Save/reopen: borders remain via CSS, not inline styles.
- Public page/post: table borders visible.

---

## Task 8: Toolbar state + reload fidelity check

Objective: after save/reload, cursor in image/table/heading updates toolbar state.

Files:
- Modify: `frontend/src/components/cms/wp-editor/wp-inline-toolbar.tsx`
- Maybe modify: `frontend/src/components/cms/wp-editor/wp-toolbar-state.ts`

Approach:
- Use `useEditorState` from `@tiptap/react` if compatible.
- Track: paragraph, h2/h3, bold/italic, list, blockquote, table, canUndo/canRedo.
- Keep `getWpToolbarBlockType(editor)` if already exists; make reactive source use it.

Verification:
- Cursor in H2 → toolbar block type H2.
- Cursor in table → table toolbar visible.
- Cursor outside table → table toolbar hidden.

---

## Task 9: Frontend sanitizer alignment

Objective: client preview does not strip content backend preserves.

Files:
- Modify: `frontend/src/lib/sanitize-html.ts`

Allow same safe set:
- figure/figcaption
- table/caption/colgroup/col/thead/tbody/tfoot/tr/th/td
- colspan/rowspan/width/height/class/style where frontend sanitizer supports safely

Verification:
```bash
cd /Users/macbook/Developer/php/web-cms/frontend
bunx eslint src/lib/sanitize-html.ts
```

---

## Task 10: Route-level regression for posts + pages

Objective: ensure both default post/page editors use fixed WP editor; classic fallback remains.

Files:
- Verify/modify:
  - `frontend/src/app/cms/dashboard/posts/new/page.tsx`
  - `frontend/src/app/cms/dashboard/posts/[id]/edit/page.tsx`
  - `frontend/src/app/cms/dashboard/pages/new/page.tsx`
  - `frontend/src/app/cms/dashboard/pages/[id]/edit/page.tsx`
  - classic/wp fallback routes under `new-classic`, `edit-classic`, `new-wp`, `edit-wp`

Verification:
```bash
cd /Users/macbook/Developer/php/web-cms/frontend
bunx eslint   "src/components/cms/wp-editor/**/*.{ts,tsx}"   "src/app/cms/dashboard/posts/new/page.tsx"   "src/app/cms/dashboard/posts/[id]/edit/page.tsx"   "src/app/cms/dashboard/pages/new/page.tsx"   "src/app/cms/dashboard/pages/[id]/edit/page.tsx"
```

---

## Task 11: Full automated verification

Backend:
```bash
cd /Users/macbook/Developer/php/web-cms/backend
php artisan test --filter=WpEditorContentPersistenceTest
php artisan test --filter='PostCrudTest|MediaFileUploadMetadataTest|WpEditorContentPersistenceTest'
./vendor/bin/pint --test config/purifier.php app/Http/Controllers/Api/V1/Admin/UploadController.php app/Http/Resources/Api/V1/Admin/MediaFileResource.php tests/Feature/WpEditorContentPersistenceTest.php
php artisan config:clear && php artisan route:cache
```

Frontend:
```bash
cd /Users/macbook/Developer/php/web-cms/frontend
bunx eslint   "src/components/cms/wp-editor/**/*.{ts,tsx}"   "src/lib/cms-admin-client.ts"   "src/lib/sanitize-html.ts"   "src/app/cms/dashboard/posts/new/page.tsx"   "src/app/cms/dashboard/posts/[id]/edit/page.tsx"   "src/app/cms/dashboard/pages/new/page.tsx"   "src/app/cms/dashboard/pages/[id]/edit/page.tsx"
python3 - <<'PY'
import shutil, pathlib
p=pathlib.Path('.next')
if p.exists(): shutil.rmtree(p)
PY
bun run build
```

If `.next` cleanup hits ENOTEMPTY:
```bash
mv .next ".next.stale.$(date +%s)" 2>/dev/null || true
bun run build
rm -rf .next.stale.*
```

---

## Task 12: Browser smoke via Playwright/Chrome DevTools MCP

Objective: prove real UI behavior, not just build.

Prereq:
- Backend running on `127.0.0.1:8000`.
- Frontend running on `127.0.0.1:3000` or configured port.
- Admin login available from existing local env.

Smoke checklist:
1. Open `/cms/dashboard/posts/new`.
2. Insert image via Upload → image appears in editor.
3. Save draft → reload edit route → image still visible with caption/alt.
4. Confirm uploaded image appears in Media Library picker.
5. Insert image via Media Library → save/reload.
6. Insert image via URL → save/reload.
7. Insert table 4x3 with header.
8. Add row before/after, add col before/after.
9. Merge cells, split cells.
10. Toggle header row/column.
11. Set align center/right in cells.
12. Set cell background color.
13. Save draft → reload edit route → table structure preserved + borders visible.
14. Repeat minimal image + table insert on `/cms/dashboard/pages/new`.
15. Open classic fallback routes; old editor still loads.

---

## Risks / tradeoffs

- TipTap table commands availability may differ by installed v3 package; verify command names in installed types before coding.
- HTMLPurifier style handling may strip some inline table styles; prefer CSS classes for visual defaults.
- Existing working tree has many uncommitted files. Must diff before edits; avoid overwriting user work.
- Full `bun run lint` may expose unrelated baseline debt; use targeted ESLint first.
- Browser smoke may need admin auth/session; if unavailable, do API-level verification + ask for credentials only if needed.

---

## Done criteria

- Image insert works from Upload, Media Library, URL in post + page editor.
- Uploaded editor images create Media Library records.
- Image HTML saves/reloads with alt/caption.
- Advanced table controls available only when needed; operations work.
- Table HTML saves/reloads; visual borders visible editor + public page.
- Backend sanitizer tests pass; XSS still stripped.
- Targeted ESLint passes.
- Frontend build passes.
- Browser smoke completed or blocker documented.
