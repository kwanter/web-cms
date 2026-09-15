# Plan: wp-editor — editable table borders (show/hide) + border color + stripes

Date: 2026-09-15

## Objective

In the wp-editor (shared by the post and page editors), the admin can control each
table's **border visibility** (bordered / borderless), **border color**, and **stripe
shading** (on/off), and the same styling renders on the published page.

Concrete interpretation of "show or not showing border and edit the border fill":
bordered vs borderless tables + border color. Cell background fill colors already
exist in the editor (Color group: Gray/Yellow/Blue/Clear) and stay as-is.

## Established facts (verified in code)

- TipTap 3.31 table extensions installed; `wp-block-canvas.tsx` already extends
  `TableCell`/`TableHeader` with a custom `backgroundColor` attribute (inline style)
  and `runWpTableCommand` maps command ids → chain commands. Extending the Table
  node with one more attribute follows the existing precedent.
- Cell fill colors already shipped via `setCellAttribute("backgroundColor", …)`.
- **Published tables are always bordered + striped** (`.article-body table` at
  globals.css:5421 forces `border: 1px solid var(--line)` and even-row shading);
  there is no opt-out today. Editor canvas mirrors its own border styles (7146+).
- `sanitize-html.ts` allows `class` + `style` on `table/th/td` (lines 39-43) →
  a class-based variant survives publish and re-edit round-trips.

## Design

Class-based variants carried in a single `tableClass` attribute on the Table node,
rendered as the table's HTML `class`:

- `wp-table--borderless` → border-color: transparent on table/th/td (geometry kept)
- `wp-table--stripes-none` → even-row background removed
- `wp-table--border-{gray|red|amber|green|blue}` → border color on table/th/td
- No class = current default (bordered + striped + default line color) → **zero
  visual change for existing content**.

Toolbar: new "Border" group in the existing table tools row (Borders on/off,
Stripes on/off, color swatches: Auto/Gray/Red/Amber/Green/Blue) with active states
derived from the current table's parsed class.

## Changes

1. `wp-block-canvas.tsx` — `WpTable = Table.extend({ addAttributes: tableClass })`
   (parseHTML: `class`, renderHTML: `{ class }`), replacing the plain
   `Table.configure(...)` in `extensions` (configure options preserved).
2. `wp-table-tools.ts` — new command ids (`border-on`, `border-off`, `stripes-on`,
   `stripes-off`, `border-color-{default,gray,red,amber,green,blue}`) + group
   "border"; pure helpers `parseTableClass` / `buildTableClass`;
   `getWpTableBorderState(editor)`; `runWpTableCommand` wiring via
   `updateAttributes("table", { tableClass })`.
3. `wp-inline-toolbar.tsx` — render the new "Border" group with active flags.
4. `globals.css` — variant rules under `.article-body` (published) and
   `.wp-editor-canvas` / `.ProseMirror` (editor) so both sides match.
5. `wp-table-tools.test.ts` — pins: parse/build round-trip, defaults, command
   wiring through the fake editor, command list updated.

## Risks

- `class` parse picks up any classes on pasted tables — accepted: published tables
  carry no other classes, and unknown classes are inert.
- Editor canvas styles differ slightly from published (e.g. editor header cells are
  gray, published are amber-tinted) — pre-existing, out of scope.
- Build-time/dtype: no API, schema, or contract changes; content only gains classes.

## Verification

- `npx vitest run src/components/cms/wp-editor/wp-table-tools.test.ts` + full suite
- `npm run typecheck` + `npm run lint`
- CI green. Operator manual check: border toggle + color on a table in the post
  editor, publish, confirm published table honors the style.

## Rollback

Revert the commit. No migration; content keeps harmless extra classes.
