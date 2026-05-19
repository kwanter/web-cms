# Plan: WP editor table borders + heading toolbar state

Repo: `/Users/macbook/Developer/php/web-cms`

## Goal
Make post/page WP editor behave like a functional WordPress-style editor:

1. Tables saved in posts/pages show visible borders in editor preview + public post/page body.
2. Saved H2/H3 content reloads correctly and toolbar reflects current block type when cursor/selection is inside heading.
3. Fix root causes, not cosmetic symptoms.

## Current evidence

- Table tags now persist after save.
- `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx` registers TipTap table extensions and sets editor class:
  - `prose-table:border-collapse`
  - `prose-th:border`
  - `prose-td:border`
- `frontend/package.json` does not include `@tailwindcss/typography`, so `prose-*` utilities may not exist/generated.
- Public renderer uses `.article-body` in `frontend/src/app/globals.css` but currently has no table/th/td border rules.
- Toolbar active state uses direct `editor.isActive(...)` in `WpInlineToolbar`, but the React component does not subscribe to TipTap selection/transaction state. Result: after loading saved HTML, H2/H3 may exist in document but toolbar UI does not update when cursor enters those nodes.
- Context7 TipTap docs confirm active toolbar values should derive from `editor.isActive('heading', { level })`, but React needs re-render on editor selection/transaction changes.

## Root-cause hypotheses

### A. Missing borders
Primary root cause: CSS gap, not persistence.
- Backend now stores `<table>`, `<th>`, `<td>`.
- Public `.article-body` lacks table cell border CSS.
- Editor relies on `prose-*` classes, but typography utilities are probably unavailable.

### B. H2/H3 toolbar state stale
Primary root cause: toolbar not reactive to editor selection state.
- `editor.isActive()` is correct, but `WpInlineToolbar` is not re-rendered on selection changes after `setContent()` or cursor movement.
- Need explicit TipTap state subscription (`useEditorState`) or a local `selectionVersion` updated via `selectionUpdate`/`transaction`.

## Implementation approach

### 1. Add explicit table CSS for editor canvas
File: `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx`

- Stop relying only on `prose-*` classes for table borders.
- Add a stable wrapper/class, e.g. `wp-editor-canvas` on editor content attrs or wrapper.
- Add CSS rules in global CSS for:
  - `.wp-editor-canvas table`
  - `.wp-editor-canvas th`
  - `.wp-editor-canvas td`
  - `.wp-editor-canvas .selectedCell`
  - `.wp-editor-canvas .column-resize-handle`
- Preserve TipTap table resize behavior.

Likely CSS:

```css
.wp-editor-canvas table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
  margin: 1rem 0;
}

.wp-editor-canvas th,
.wp-editor-canvas td {
  border: 1px solid rgb(203 213 225);
  padding: 0.5rem 0.75rem;
  vertical-align: top;
}

.wp-editor-canvas th {
  background: rgb(241 245 249);
  font-weight: 700;
}
```

### 2. Add public article table CSS
File: `frontend/src/app/globals.css`

- Add table rendering under existing `.article-body` block.
- Must work for posts and pages because both render with `.article-body`.

Likely CSS:

```css
.article-body table {
  width: 100%;
  border-collapse: collapse;
  margin: 1.25em 0;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 14px;
}

.article-body th,
.article-body td {
  border: 1px solid var(--line);
  padding: 0.75rem 0.9rem;
  text-align: left;
  vertical-align: top;
}

.article-body th {
  background: rgba(214, 118, 16, 0.08);
  font-weight: 700;
  color: var(--display);
}

.article-body tr:nth-child(even) td {
  background: rgba(122, 87, 64, 0.035);
}
```

If rounded corners with collapsed borders look bad, wrap only via border and keep collapse; avoid changing saved HTML.

### 3. Make toolbar reactive to TipTap selection state
File: `frontend/src/components/cms/wp-editor/wp-inline-toolbar.tsx`

Preferred: use `useEditorState` from `@tiptap/react` if available in installed TipTap 3.22.

Pattern:

```ts
const state = useEditorState({
  editor,
  selector: ({ editor }) => ({
    h2: editor.isActive('heading', { level: 2 }),
    h3: editor.isActive('heading', { level: 3 }),
    bold: editor.isActive('bold'),
    italic: editor.isActive('italic'),
    bulletList: editor.isActive('bulletList'),
    orderedList: editor.isActive('orderedList'),
    blockquote: editor.isActive('blockquote'),
    table: editor.isActive('table'),
    canUndo: editor.can().undo(),
    canRedo: editor.can().redo(),
  }),
});
```

Fallback if `useEditorState` import/lint fails:

- Add local state counter in toolbar.
- Subscribe to `selectionUpdate`, `transaction`, and `update`.
- Cleanup listeners on unmount.
- Use counter only to force re-render; keep `editor.isActive()` as source of truth.

### 4. Add block type dropdown or visual current block label
File: `frontend/src/components/cms/wp-editor/wp-inline-toolbar.tsx`

To make the editor feel WP-like and self-evident:
- Add small `Select` or native `<select>` for block type: Paragraph, Heading 2, Heading 3.
- `value` derived from active state:
  - `heading-2` if H2 active
  - `heading-3` if H3 active
  - `paragraph` otherwise
- On change:
  - paragraph -> `setParagraph()`
  - h2 -> `setHeading({ level: 2 })` or `toggleHeading({ level: 2 })`
  - h3 -> `setHeading({ level: 3 })`

Use deterministic set commands, not toggles, for dropdown.

### 5. Ensure loaded HTML parse is not degrading headings
Files:
- `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx`
- `frontend/src/components/cms/wp-editor/wp-editor-api.ts`
- `backend/config/purifier.php`

Checks:
- Confirm saved content still contains `<h2>`/`<h3>` from API response.
- Confirm `StarterKit` heading extension supports levels 2 and 3 by default.
- If needed, configure `StarterKit.configure({ heading: { levels: [2, 3] } })` or custom Heading extension only if current default parsing fails.
- Avoid unnecessary schema changes unless reproduction proves needed.

### 6. Add/extend tests
Backend:
- Extend `backend/tests/Feature/WpEditorContentPersistenceTest.php` to include `<h2>` and `<h3>` persistence if not already covered.
- Assert sanitized saved content includes `<h2>` and `<h3>`.

Frontend:
- If test harness permits, add a small Vitest test for toolbar active selector helper if extracted.
- Safer option: extract pure helper:
  - `getWpToolbarState(editor)` if practical.
  - Unit test with minimal mock for state derivation.
- If too much friction, rely on ESLint + browser smoke.

### 7. Browser smoke validation
Use Chrome DevTools/Playwright if local app can run.

Flow:
1. Open CMS dashboard post edit route.
2. Load saved post containing:
   - paragraph
   - H2
   - H3
   - table
3. Click inside H2 -> toolbar/dropdown shows H2 active.
4. Click inside H3 -> toolbar/dropdown shows H3 active.
5. Click paragraph -> toolbar shows Paragraph/no H2/H3 active.
6. Table cells display borders inside editor.
7. Save.
8. Open public post/page preview/detail.
9. Table borders visible in `.article-body`.

### 8. Verification commands

Backend:

```bash
cd /Users/macbook/Developer/php/web-cms/backend
php artisan test --filter=WpEditorContentPersistenceTest
php artisan test --filter='PostCrudTest|WpEditorContentPersistenceTest'
./vendor/bin/pint --test config/purifier.php tests/Feature/WpEditorContentPersistenceTest.php
php artisan config:clear && php artisan route:cache
```

Frontend:

```bash
cd /Users/macbook/Developer/php/web-cms/frontend
bunx eslint \
  src/components/cms/wp-editor/wp-block-canvas.tsx \
  src/components/cms/wp-editor/wp-inline-toolbar.tsx \
  src/app/globals.css
bun run build
```

If build hits stale `.next` ENOTEMPTY:

```bash
mv .next ".next.stale.$(date +%s)" 2>/dev/null || true
bun run build
rm -rf .next.stale.*
```

## Files likely to change

- `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx`
- `frontend/src/components/cms/wp-editor/wp-inline-toolbar.tsx`
- `frontend/src/app/globals.css`
- `backend/tests/Feature/WpEditorContentPersistenceTest.php`

Possible only if evidence demands:
- `backend/config/purifier.php`
- `frontend/src/lib/sanitize-html.ts`

## Non-goals

- Do not delete classic editor routes/components.
- Do not replace TipTap with another editor.
- Do not disable sanitization.
- Do not store border as inline style unless user specifically wants per-table styling controls.

## Risks / tradeoffs

- Table styling in global `.article-body` affects all existing public posts/pages containing tables. This is desired but should be visually checked.
- `useEditorState` API may differ by TipTap version. If unsupported, use event subscription fallback.
- CSS variables like `var(--line)` may be subtle; choose a visible fallback if border appears too faint.

## Acceptance criteria

- Saved table visible with borders in editor and public post/page.
- Saved H2/H3 remain H2/H3 after reload.
- Toolbar/dropdown reflects H2/H3/paragraph based on current cursor position.
- Save/reload does not degrade rich content.
- Tests/build/lint pass for touched scope.
