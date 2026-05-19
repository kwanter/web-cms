# WP Editor Image Editor + Settings Gear + List View Plan

> For Hermes: use subagent-driven-development or implement task-by-task with strict TDD where practical. Preserve post/page WP editor routes and classic fallbacks.

Goal: Make the WordPress-like post/page editor image editing, block settings, settings gear, and list view work reliably for both posts and pages.

Architecture:
- Keep TipTap as the document engine.
- Add editor-state plumbing from `WpBlockCanvas` up to `WpEditorScreen` so topbar/list/sidebar know current block selection.
- Implement image editing through selected image/figure attributes and a settings panel, not raw DOM hacks.
- Implement settings gear as real sidebar toggle/focus behavior.
- Implement list view from TipTap JSON, allowing block selection/focus and basic block actions.

Tech stack:
- Next.js 16, React 19, TypeScript.
- TipTap 3 extensions: Image, Table, StarterKit; Context7 notes confirm `Image.configure({ resize: ... })`, `updateAttributes('image', attrs)`, React NodeView/updateAttributes, FloatingMenu/BubbleMenu patterns.
- Existing Laravel sanitizer/persistence already supports figure/img/table tags; avoid backend changes unless tests show stripping.

Key UX acceptance:
- Post + page editor both share same implementation via `WpEditorScreen`; fix once covers both.
- Image editor works for uploaded/library/URL images already inserted.
- User can click image -> see image settings -> edit alt/title/caption/align/size/link/open-in-new-tab/remove/replace.
- Settings gear toggles right sidebar; on mobile/tablet it appears as overlay/drawer, not dead/disabled.
- Sidebar tabs: Document + Block. Block tab shows selected block controls.
- List view button opens navigable block outline. Click item focuses/selects block in editor. Nested list items readable. Empty doc handled.
- Save/reload preserves image markup and block settings allowed by sanitizer.

Non-goals / YAGNI:
- No Gutenberg block JSON schema migration.
- No drag-and-drop block reordering in this phase unless trivial after list selection.
- No full WordPress media crop editor; implement metadata/layout editing first.

## Task 1 — Baseline diagnostics + routes verification

Objective: Confirm current state before edits.

Files: none.

Steps:
1. Run:
   `cd /Users/macbook/Developer/php/web-cms && pwd && git rev-parse --show-toplevel && git status --short`
2. Run targeted frontend lint baseline:
   `cd frontend && bunx eslint "src/components/cms/wp-editor/**/*.{ts,tsx}" "src/app/cms/dashboard/**/{new-wp,edit-wp}/page.tsx"`
3. Run backend persistence baseline:
   `cd backend && php artisan test --filter=WpEditorContentPersistenceTest`
4. Record pre-existing failures separately; do not mix with new work.

Expected:
- repo root `/Users/macbook/Developer/php/web-cms`
- backend tests pass
- targeted lint either passes or has known baseline issues documented before patching.

## Task 2 — Add editor state model + pure list parser tests

Objective: Create typed selection/list-view model with unit-testable pure helpers.

Create:
- `frontend/src/components/cms/wp-editor/wp-editor-state.ts`
- `frontend/src/components/cms/wp-editor/wp-editor-state.test.ts` if Vitest already configured; otherwise create pure helpers only and verify via `tsc/eslint`.

Implement types:
- `WpSelectedBlock`: `{ id: string; type: string; label: string; level?: number; pos: number; attrs?: Record<string, unknown>; text?: string }`
- `WpEditorOutlineItem`: same shape plus `depth: number; children?: WpEditorOutlineItem[]` if needed.

Implement helpers:
- `getBlockLabel(type, attrs, text)` examples:
  - heading -> `Heading: <text>`
  - paragraph -> first 60 chars or `Paragraph`
  - image -> `Image: <alt|src filename>`
  - table -> `Table`
  - bulletList/orderedList -> `List`
- `buildOutlineFromTiptapJson(json)` recursively walks document JSON and emits top-level/editor-visible block rows with depth.
- `findSelectableBlockAtSelection(editor)` or pure adapter later in Task 3.

Verification:
- If tests available: run `cd frontend && bun run test -- wp-editor-state` or matching command from package scripts.
- Always run targeted ESLint on new file.

## Task 3 — Expose TipTap editor state from `WpBlockCanvas`

Objective: Let parent/topbar/sidebar/list-view react to selected block + outline.

Modify:
- `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx`
- `frontend/src/components/cms/wp-editor/wp-editor-canvas.tsx`
- `frontend/src/components/cms/wp-editor/wp-editor-screen.tsx`

Add prop to `WpBlockCanvas`:
- `onEditorStateChange?: (state: { selectedBlock: WpSelectedBlock | null; outline: WpEditorOutlineItem[]; canUndo: boolean; canRedo: boolean }) => void`

Implementation details:
- Subscribe to TipTap `selectionUpdate`, `transaction`, `update`.
- On each event, compute selected block using `$from` / current node, include pos.
- Build outline from `editor.getJSON()`.
- Expose imperative handle methods:
  - `focusBlock(pos: number): void`
  - `updateImage(attrs: Partial<{ src: string; alt: string; title: string; width: string; height: string; class: string }>): void`
  - `deleteSelectionOrBlock(pos?: number): void`
  - `replaceSelectedImage(value: WpImageInsertValue): void`

Verification:
- Targeted ESLint.
- Manual dev check: click paragraph/heading/image/table -> state changes visible once sidebar/list implemented.

## Task 4 — Implement image node support/resizing/editing foundation

Objective: Make image attrs editable + persistent.

Modify:
- `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx`
- `frontend/src/lib/sanitize-html.ts` only if new attrs/classes missing.
- `backend/config/purifier.php` only if backend strips new attrs/classes.
- `backend/tests/Feature/WpEditorContentPersistenceTest.php` if sanitizer coverage expands.

Implementation:
- Configure TipTap Image using Context7-supported resizing if installed in current TipTap version:
  `Image.configure({ inline: false, allowBase64: false, resize: { enabled: true, directions: ['bottom-right','bottom-left','top-right','top-left'], minWidth: 80, minHeight: 80, alwaysPreserveAspectRatio: true } })`
- If TypeScript/types reject `resize`, fallback to CSS + attrs editing; do not block phase.
- Add image attribute handling for `title`, `width`, `height`, `class` if current Image extension accepts via HTMLAttributes/renderHTML extension override. Prefer extending Image extension only if needed.
- Keep inserted HTML WP-like:
  `<figure class="wp-block-image alignnone"><img src="..." alt="..." /></figure><p></p>`
- Alignment via figure/image class values: `alignnone`, `alignleft`, `aligncenter`, `alignright`, `alignwide`, `alignfull`.

Verification:
- Insert image, select image, edit attrs via later panel, save/reload.
- Backend test should assert title/width/height/class survive if added.

## Task 5 — Build Block Settings panel

Objective: Replace placeholder Block tab with real controls for selected block.

Create:
- `frontend/src/components/cms/wp-editor/sidebar/block-settings.tsx`

Modify:
- `frontend/src/components/cms/wp-editor/wp-editor-sidebar.tsx`
- `frontend/src/components/cms/wp-editor/wp-editor-screen.tsx`

Controls:
- Common block info: type, short label, remove block button.
- Paragraph/heading: alignment buttons left/center/right/justify using `setTextAlign`.
- Heading: level H2/H3/H4 selector if supported by toolbar/doc conventions.
- Image block:
  - preview thumbnail
  - alt text input
  - title input
  - caption input (figure figcaption; if hard to map safely, implement via selected figure HTML update helper)
  - width/height inputs
  - alignment select
  - replace image button -> opens existing `WpMediaInsertDialog`
  - remove image button
- Table block:
  - row/column quick actions can call existing TipTap table commands or link to inline toolbar.

Rules:
- Block tab disabled only when no selection; show helpful empty state.
- Do not mutate raw HTML string directly from sidebar unless using a helper with tests.

Verification:
- Select image -> Block tab shows Image controls.
- Edit alt/title/width/class -> editor updates immediately, `onContentChange` fires, save persists.

## Task 6 — Make Settings gear real

Objective: Topbar gear toggles sidebar and focuses Document/Block tab.

Modify:
- `frontend/src/components/cms/wp-editor/wp-editor-topbar.tsx`
- `frontend/src/components/cms/wp-editor/wp-editor-screen.tsx`
- `frontend/src/components/cms/wp-editor/wp-editor-sidebar.tsx`

Implementation:
- Add state in `WpEditorScreen`:
  - `sidebarOpen: boolean`
  - `sidebarTab: 'document' | 'block'`
- Topbar props:
  - `sidebarOpen`, `onToggleSidebar`, `onOpenListView`
- Gear behavior:
  - click toggles sidebar
  - if selected block exists, optionally switch to Block tab; else Document tab
- Sidebar behavior:
  - desktop: right panel shown/hidden based on state
  - mobile: fixed overlay drawer with close button
  - Tabs controlled by `sidebarTab`.

Verification:
- Gear no longer disabled.
- Hide/show works desktop.
- Mobile width emulation with Chrome DevTools: drawer usable.

## Task 7 — Implement List View panel

Objective: Replace disabled List View button with a real outline.

Create:
- `frontend/src/components/cms/wp-editor/wp-list-view-panel.tsx`

Modify:
- `frontend/src/components/cms/wp-editor/wp-editor-topbar.tsx`
- `frontend/src/components/cms/wp-editor/wp-editor-screen.tsx`

Implementation:
- Add state `listViewOpen`.
- Topbar List view button toggles panel.
- Panel can be left drawer/dropdown below topbar.
- Renders `outline` from Task 3 with icons per type: paragraph, heading, image, gallery/figure, table, list, quote, youtube.
- Click row calls `canvasRef.current.focusBlock(item.pos)` and closes panel on small screens.
- Highlight current selected block by id/pos.
- Empty state: `No blocks yet. Start typing or use Inserter.`

Verification:
- Insert heading, paragraph, image, table -> list view shows all.
- Click image row -> editor focuses image and Block settings shows image controls.

## Task 8 — Image replace flow

Objective: Reuse existing media dialog for replacing selected image.

Modify:
- `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx`
- `frontend/src/components/cms/wp-editor/sidebar/block-settings.tsx`

Implementation:
- Add `imageDialogMode: 'insert' | 'replace'` in canvas or screen.
- Existing toolbar/slash image uses insert mode.
- Block Settings Replace button opens dialog in replace mode.
- On insert result in replace mode: update selected image src/alt; keep caption/alignment unless user changes.

Verification:
- Insert image A, select, Replace, choose/upload image B -> same block updates, no duplicate image unless intended.

## Task 9 — Persistence/sanitizer regression

Objective: Prove image editor attrs survive save/reload and unsafe attrs still stripped.

Modify:
- `backend/tests/Feature/WpEditorContentPersistenceTest.php`
- `frontend/src/lib/sanitize-html.ts` if needed.
- `backend/config/purifier.php` if needed.

Assertions to add:
- `figure class="wp-block-image aligncenter"` survives.
- `img title="..." width="640" height="480" class="..."` survives if supported.
- `figcaption` survives.
- `onload/onerror/javascript:` still stripped.

Run RED/GREEN:
1. Add test and run it.
2. If fails due sanitizer, minimally update allowlist.
3. Re-run.

## Task 10 — Verification matrix

Commands:
1. Backend:
   `cd backend && php artisan test --filter=WpEditorContentPersistenceTest`
2. PHP style if backend touched:
   `cd backend && ./vendor/bin/pint --test config/purifier.php tests/Feature/WpEditorContentPersistenceTest.php`
3. Frontend targeted lint:
   `cd frontend && bunx eslint "src/components/cms/wp-editor/**/*.{ts,tsx}" src/lib/sanitize-html.ts`
4. Frontend build:
   `cd frontend && python3 - <<'PY'\nimport pathlib, shutil\np=pathlib.Path('.next')\nif p.exists(): shutil.rmtree(p)\nPY\nbun run build`
5. Browser smoke via Chrome DevTools/Playwright:
   - posts new/edit WP route
   - pages new/edit WP route
   - insert/upload image
   - click image -> Block settings edit alt/title/caption/align/size
   - replace image
   - open list view, click blocks
   - gear hide/show sidebar
   - save draft, reload, verify content preserved

Manual acceptance checklist:
- Image editor controls visible and functional.
- Block settings no placeholder dead text.
- Gear not disabled; toggles sidebar.
- List view not disabled; navigates blocks.
- Post + page routes both OK.
- Existing classic fallback untouched.

Rollback:
- If TipTap image resize option unsupported, remove only resize config and keep metadata/layout editing.
- If sanitizer changes over-strip, revert sanitizer/purifier changes and keep frontend UI hidden for unsupported attrs until backend allowlist is corrected.
