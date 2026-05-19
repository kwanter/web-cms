# WP editor table tools fix plan

## Scope
Fix missing/weak table editor functions in WP-like post/page editor, for both new + edit post/page routes.

## Current evidence
- Editor uses TipTap table extensions in `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx`:
  - `Table.configure({ resizable: true, handleWidth: 5, cellMinWidth: 80 })`
  - `TableRow`, `TableHeader`, `TableCell`
  - `TextAlign` includes `tableCell`, `tableHeader`
- Toolbar has table command buttons in `wp-inline-toolbar.tsx`, but functions are hidden behind `editor.isActive("table")` and can be hard to discover/use.
- Slash inserter has only basic `insertTable({ rows: 3, cols: 3, withHeaderRow: true })`.
- Backend persistence test already covers table HTML surviving sanitizer.
- Context7 confirms TipTap command set: `insertTable`, `addColumnBefore/After`, `deleteColumn`, `addRowBefore/After`, `deleteRow`, `deleteTable`, `mergeCells`, `splitCell`, `toggleHeaderRow`, `toggleHeaderColumn`, `toggleHeaderCell`, `setCellAttribute`, `fixTables`.

## Likely root cause
Table extension exists, but table tools are not exposed as a reliable WordPress-like editing surface:
1. Table management only appears when selection is inside a table.
2. Insert flow is prompt-based and not obvious.
3. Commands lack availability guards (`editor.can()`/active selection) and fallback UX.
4. Table-specific controls are cramped into the main toolbar, likely clipped/hidden after recent layout containment work.
5. No frontend regression tests proving table helper behavior/visibility.

## Fix strategy
Keep sanitizer + existing editor architecture. Add a dedicated, always-discoverable table UX and test helpers.

## Implementation steps

### 1. Add testable table command helper module
Create:
- `frontend/src/components/cms/wp-editor/wp-table-tools.ts`

Exports:
- `sanitizeTableSize(rows, cols)`
- `getTableCommandAvailability(editor)`
- `insertWpTable(editor, options)`
- `runWpTableCommand(editor, command)`

Commands to support:
- insert table
- row before / row after / delete row
- column before / column after / delete column
- toggle header row / header column / header cell
- merge cells / split cell / mergeOrSplit if useful
- align left/center/right
- cell bg: gray/yellow/blue/clear
- fix tables
- delete table

### 2. RED tests first
Add/extend Vitest:
- `frontend/src/components/cms/wp-editor/wp-table-tools.test.ts`

Test:
- clamps rows/cols safely
- exposes full command list labels/ids
- marks table-only commands unavailable when not in table
- maps command ids to command names consistently

Run before implementation:
- `cd frontend && bunx vitest run src/components/cms/wp-editor/wp-table-tools.test.ts`
Expected: fail.

### 3. Replace prompt-only insertion with small table picker
Modify:
- `frontend/src/components/cms/wp-editor/wp-inline-toolbar.tsx`

Plan:
- Insert Table button opens compact popover/dropdown/panel, not browser prompts.
- Quick presets: `2x2`, `3x3`, `4x4`, `5x5`, `Custom` optional.
- Use helper `insertWpTable`.
- Keep slash inserter table → `3x3` fast insert.

If project lacks popover component, use simple inline expanded panel controlled by `useState` to avoid adding new shadcn dependency.

### 4. Make table controls visible + grouped
In `wp-inline-toolbar.tsx`:
- Keep main toolbar compact.
- When selection inside table, show second row/section: `Table tools`.
- Use grouped labels, not only icons:
  - Rows: Before / After / Delete
  - Columns: Before / After / Delete
  - Header: Row / Column / Cell
  - Cells: Merge / Split
  - Align: Left / Center / Right
  - Color: Gray / Yellow / Blue / Clear
  - Repair / Delete table
- Add disabled states using helper availability.
- Ensure `max-w-full overflow-x-auto min-w-0` so controls don’t overlap sidebar/canvas.

### 5. Optional inspector support
If quick toolbar still too crowded, add table block section in:
- `frontend/src/components/cms/wp-editor/sidebar/block-settings.tsx`

Only when selected block/table cell/table header/table:
- show row/column/header/delete actions.
- use same helper command ids.

This makes table functions available from sidebar too.

### 6. CSS verify table editing affordances
Review `frontend/src/app/globals.css` existing table CSS.
Ensure editor has:
- visible borders
- selected cell overlay
- column resize handle
- no overflow beyond canvas

No inline border storage unless explicitly needed.

### 7. Backend persistence sanity
Backend likely already OK, but rerun:
- `cd backend && php artisan test --filter=WpEditorContentPersistenceTest`
If missing attrs found, minimally extend purifier + assertion.

### 8. Verification
Frontend:
- `cd frontend && bunx vitest run src/components/cms/wp-editor/wp-table-tools.test.ts src/components/cms/wp-editor/wp-editor-state.test.ts`
- `cd frontend && bunx eslint src/components/cms/wp-editor/wp-inline-toolbar.tsx src/components/cms/wp-editor/wp-slash-inserter.tsx src/components/cms/wp-editor/wp-table-tools.ts src/components/cms/wp-editor/wp-table-tools.test.ts`
- `cd frontend && bun run build`

Backend:
- `cd backend && php artisan test --filter=WpEditorContentPersistenceTest`
- `cd backend && ./vendor/bin/pint --test config/purifier.php tests/Feature/WpEditorContentPersistenceTest.php`

Browser smoke if auth available:
1. Open `/cms/dashboard/posts/new` and `/cms/dashboard/pages/new`.
2. Insert 3x3 table from toolbar.
3. Insert table from quick inserter.
4. Click inside table → table tools visible.
5. Add/delete row + column.
6. Toggle header row/column/cell.
7. Merge + split cells.
8. Align cell text + set/clear cell bg.
9. Save, reload edit route → table structure/styles persist.
10. Confirm no horizontal page overflow/sidebar overextension.

## Files expected to change
- `frontend/src/components/cms/wp-editor/wp-table-tools.ts` new
- `frontend/src/components/cms/wp-editor/wp-table-tools.test.ts` new
- `frontend/src/components/cms/wp-editor/wp-inline-toolbar.tsx`
- `frontend/src/components/cms/wp-editor/wp-slash-inserter.tsx`
- maybe `frontend/src/components/cms/wp-editor/sidebar/block-settings.tsx`
- maybe `frontend/src/app/globals.css`
- maybe `backend/config/purifier.php`
- maybe `backend/tests/Feature/WpEditorContentPersistenceTest.php`

## Non-goals
- Do not replace TipTap.
- Do not disable sanitizer.
- Do not remove classic editor routes.
- Do not redesign whole WP editor UI beyond table controls.
