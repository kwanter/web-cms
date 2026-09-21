---
title: Editor Text Alignment Completion & Block Repositioning
version: 1.1
date_created: 2026-09-21
last_updated: 2026-09-21
status: Draft
upstream_prd: none (comprehensive user brief; PRD bypassed per AGENTS.md policy)
clarification_report: docs/audit/clarification-report-editor-align-block-move-2026-09-21.md
target_plan: /plan/plan-feature-editor-align-block-move-v1.0.md
---

# Technical Specification: Editor Text Alignment Completion & Block Repositioning

## 1. Purpose & Scope

Complete text-alignment coverage and add block repositioning in the WordPress-style
block editor (`frontend/src/components/cms/wp-editor/`) used by both **Post** and
**Page** editors.

Verified codebase reality (2026-09-21):

- TipTap 3 `TextAlign` is already configured in `wp-block-canvas.tsx`
  (types: `paragraph`, `heading`, `tableCell`, `tableHeader`) and the canvas
  handle already exposes `setTextAlign("left" | "center" | "right" | "justify")`.
- The sidebar `block-settings.tsx` already renders all four alignment buttons.
- **Gap A:** the inline toolbar (`wp-inline-toolbar.tsx`) maps icons for
  `align-left|center|right` only — `align-justify` has no icon mapping and no
  dispatch entry.
- **Gap B:** `wp-table-tools.ts` dispatches `align-left|center|right` only —
  `align-justify` is missing for table cell/header content.
- **Gap C:** no block repositioning exists anywhere in `wp-editor/`
  (no `moveBlock`, drag, or reorder commands). The established seam pattern is
  imperative canvas-handle methods operating on top-level blocks
  (`focusBlock(pos)`, `deleteSelectionOrBlock(pos)`, `duplicateWpBlock($from.node(1))`).

This spec therefore specifies: (1) alignment parity — all four alignments on
every tool surface, (2) a new `moveBlock` capability with sidebar buttons and
`Alt-Shift-ArrowUp/ArrowDown` keyboard shortcuts.

### 1.1 Out of Scope

- Any backend change. `config/purifier.php` already allowlists `text-align` in
  `CSS.AllowedProperties` and `style` attributes on `p`, `h1`–`h6`, `td`, `th`.
  Content remains a single `contentHtml` string; block order = document order.
- Drag-and-drop / canvas hover drag handles (explicitly rejected in favor of
  sidebar + keyboard; `div[data-drag-handle]` purifier allowlisting is
  pre-existing and untouched).
- Move buttons in List View rows (potential follow-up; not in this spec).
- Any new alignment targets (e.g. images, figures) beyond the existing
  TextAlign `types` configuration.
- New npm dependencies.

### 1.2 Open Questions & Assumptions

- **ASSUMPTION:** "Text tool" = inline toolbar + Block Settings sidebar; the
  goal is parity, not building alignment from scratch.
- **ASSUMPTION:** "Block" = top-level node of the editor document
  (depth 1 in the ProseMirror doc), consistent with `duplicateWpBlock`.
- **ASSUMPTION:** Applies to both `WpContentType = "post" | "page"` (same screen).
- **CLARIFICATION RESOLVED:** Repositioning UX = sidebar buttons + keyboard
  shortcuts (user decision, 2026-09-21).

## 2. Definitions & Domain Model (Aligned with `CONTEXT.md`)

- **Editor Block**: A top-level node in the TipTap editor document (paragraph,
  heading, image, table, list, blockquote, embed). The unit of selection,
  deletion, duplication, and — with this spec — repositioning.
  `_Avoid_: block (unqualified), section, widget, node (in user-facing copy)`
  — `CONTEXT.md` reserves "Section" for Homepage Payload slices; "Editor Block"
  must not be conflated with it.
- **Text Alignment**: The horizontal alignment (`left`, `center`, `right`,
  `justify`) applied to text-bearing nodes; serialized as
  `style="text-align:…"` and permitted by the backend purifier.
- **Relevant ADRs:** none created (triple-gate not met: reversible, unsurprising,
  no real architectural trade-off — see §9).

## 3. Requirements, Constraints & Guidelines

- **REQ-001**: The inline toolbar must dispatch and render all four alignments
  (`align-left`, `align-center`, `align-right`, `align-justify`), including a
  `TextAlignJustify` icon mapping for `align-justify`.
- **REQ-002**: `wp-table-tools.ts` must dispatch `align-justify` for table cell
  and header content, completing the existing `align-left|center|right` set.
- **REQ-003**: Block Settings sidebar must provide **Move Up** and **Move Down**
  buttons that reposition the selected top-level block via the canvas handle.
- **REQ-004**: Keyboard shortcuts `Alt-Shift-ArrowUp` / `Alt-Shift-ArrowDown`
  must move the top-level block containing the cursor/selection up/down.
- **REQ-005**: After a move, editor focus must follow the moved block
  (selection restored onto it).
- **REQ-006**: Moving the first block up or the last block down must be a safe
  no-op (returns `false`, document unchanged, no error).
- **REQ-007**: Move must operate on the **top-level** block containing the
  selection — e.g. cursor inside a table cell moves the whole table, not the row.
  When a text selection spans multiple blocks, the **anchor block** (the
  top-level block containing the selection anchor/start) is the one that moves
  (Clarification #1, 2026-09-21).
- **REQ-008**: Move must preserve the block's full node content/attributes
  (round-trip through `node.toJSON()` is acceptable; `setTextAlign`-style
  attribute rewriting is not required).
- **SEC-001**: No new HTML serialization paths; moved content flows through the
  existing `contentHtml` → purifier pipeline unchanged.
- **SEC-002**: Keyboard shortcuts must not preventDefault when the editor is
  unfocused (browser behavior outside the editor is untouched).
- **CON-001**: No new npm dependencies; implement with TipTap/ProseMirror APIs
  already in the bundle.
- **CON-002**: Canvas handle surface changes are additive only — existing
  `setTextAlign`, `focusBlock`, `deleteSelectionOrBlock` signatures untouched.
- **CON-003**: All editor artifacts remain English (code, comments, docs).

## 4. Interfaces & Data Contracts

### 4.1 API & Service Contracts

```typescript
// wp-block-canvas.tsx — WpBlockCanvasHandle (additive)
export type WpBlockCanvasHandle = {
  // existing members unchanged: setTextAlign, focusBlock,
  // deleteSelectionOrBlock, replaceSelectedImage, updateImage, ...
  /**
   * Move the top-level block containing `pos` (or the current selection when
   * omitted) one position up/down. Returns false when the move is a no-op
   * (first block up / last block down / no containing block).
   */
  moveBlock: (direction: "up" | "down", pos?: number) => boolean;
};

// wp-block-move.ts — new pure seam (unit-testable without React)
import type { Editor } from "@tiptap/react";

export function moveWpBlock(editor: Editor, direction: "up" | "down"): boolean;

// wp-inline-toolbar.tsx — toolbar item ids (complete set)
type WpAlignCommand = "align-left" | "align-center" | "align-right" | "align-justify";

// Serialized result (unchanged shape, alignment example):
// <p style="text-align:justify">…</p>
// <h2 style="text-align:center">…</h2>
// <td style="text-align:right">…</td>
```

### 4.2 Data Storage Schema

No schema change. `posts.content` / `pages.content` (MySQL `LONGTEXT`/SQLite
`TEXT`) keep storing the single HTML string produced by the editor.

```sql
-- No migration. Reference only:
-- posts.content / pages.content already exist; document order encodes block order.
```

## 5. Acceptance Criteria & Testable Behaviors

- **AC-001**: Given cursor in a paragraph, When inline toolbar `align-justify`
  is clicked, Then the block serializes `style="text-align:justify"` and the
  justify icon renders in the toolbar.
- **AC-002**: Given cursor inside a table cell, When table tools
  `align-justify` runs, Then the cell content alignment becomes justify.
- **AC-003**: Given a document of 3+ top-level blocks and the middle block
  selected, When `moveBlock("up")`, Then it swaps with the previous block and
  focus lands on the moved block.
- **AC-004**: Given the same state, When `moveBlock("down")`, Then it swaps
  with the next block, content of both blocks intact.
- **AC-005**: Given the first (last) block selected, When `moveBlock("up")`
  (`moveBlock("down")`), Then return value is `false` and document JSON is
  unchanged.
- **AC-006**: Given cursor inside a table cell of a top-level table, When
  `moveBlock("up")`, Then the entire table moves; the cell/row structure is
  untouched.
- **AC-007**: Given cursor in a block, When `Alt-Shift-ArrowUp` /
  `Alt-Shift-ArrowDown` pressed, Then the block moves exactly as REQ-003/004.
- **AC-008**: Given alignment applied to a paragraph, When the document is
  saved and reloaded (admin round-trip), Then `text-align` style survives —
  **asserted by an automated backend Feature test** (admin create → re-fetch;
  purifier allowlist verified in `config/purifier.php`) so the behavior is
  CI-gated (Clarification #2, 2026-09-21).
- **AC-009**: Given image / blockquote / list / youtube-embed top-level blocks,
  When moved, Then each relocates intact (all top-level node types).
- **AC-010**: Given a top-level block was moved (up or down), When undo
  executes **exactly once**, Then document order is exactly as before the move
  — one move = one history step (Clarification #3, 2026-09-21).

## 6. Test Automation Strategy & Pre-Agreed Test Seams (TDD Blueprint)

### 6.1 Pre-Agreed Test Seams Matrix

| Requirement | Test Seam (Public Boundary) | Test Level | Mocking Rules |
|---|---|---|---|
| REQ-001 (justify toolbar) | `wp-inline-toolbar.tsx` icon map + command dispatch | Unit (`*.test.tsx`) | Mock editor chain (pattern: `wp-table-tools.test.ts`) |
| REQ-002 (table justify) | `moveTable…/align` dispatch in `wp-table-tools.ts` | Unit | Mock `chain.setTextAlign` — assert `"justify"` passes through |
| REQ-003/005/006/007/008 (move) | `moveWpBlock(editor, direction)` in `wp-block-move.ts` | Unit (pure) | Fake-chain editor stub (pattern: `wp-inline-toolbar-state.test.ts`); no React render |
| REQ-004 (shortcuts) | `keyboardShortcuts` config in `wp-block-canvas.tsx` | Unit | Assert handler delegates to `moveWpBlock`; jsdom key event optional |
| REQ-003 (sidebar buttons) | `BlockSettings` buttons → `canvasRef.moveBlock` | Component (`*.test.tsx`) | Stub canvas ref handle; assert call args |
| AC-008 (round-trip) | Admin create → re-fetch Feature test in `backend/tests/Feature/` | Integration | Real DB (SQLite in-memory); zero mocks; characterization guard (may be GREEN-first) |
| AC-010 (single undo) | `moveWpBlock(editor, direction)` unit seam | Unit | Real headless editor; assert one `editor.commands.undo()` restores order |

### 6.2 Mocking & Isolation Boundaries

- **Real Implementation:** ProseMirror document transforms inside `moveWpBlock`
  (use a real TipTap `Editor` with a real schema in unit tests where chain
  stubs are insufficient — TipTap supports headless instantiation in jsdom).
- **Allowed Mocks:** `canvasRef` handle in component tests; editor chain stubs
  for dispatch-table tests.
- **Prohibited:** Mocking the purifier pipeline or asserting on serialized HTML
  with hand-rolled string parsing in place of the real editor schema.

## 7. Project Structure & Executable Commands

- **Target Directories:**
  - `frontend/src/components/cms/wp-editor/wp-block-move.ts` (new, pure logic)
  - `frontend/src/components/cms/wp-editor/wp-block-move.test.ts` (new)
  - `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx` (handle + shortcuts)
  - `frontend/src/components/cms/wp-editor/wp-inline-toolbar.tsx` (justify icon/dispatch)
  - `frontend/src/components/cms/wp-editor/wp-table-tools.ts` (+ `align-justify`)
  - `frontend/src/components/cms/wp-editor/sidebar/block-settings.tsx` (move buttons)
  - `frontend/src/components/cms/wp-editor/wp-editor-types.ts` (types, if needed)
- **Build Command:** `npm run build` (in `frontend/`)
- **Test Command:** `npm run test` (Vitest 3, co-located `*.test.ts(x)`)
- **Typecheck Command:** `npm run typecheck` (`tsc --noEmit`)
- **Lint Command:** `npm run lint`

## 8. Implementation Guardrails (Three-Tier System)

- **Always do:** RED-GREEN-REFACTOR per `CONSTRAINTS.md`; follow fake-chain test
  patterns already in `wp-editor/*.test.ts`; keep `WpBlockCanvasHandle` additive;
  verify with `npm run test && npm run typecheck && npm run lint` before commit.
- **Ask first:** Touching `config/purifier.php` (should NOT be needed);
  adding any dependency; extending move UI to List View.
- **Never do:** Modify backend source for this feature; add `@ts-ignore` /
  `eslint-disable`; skip or weaken existing editor tests; conflate "Editor Block"
  with homepage "Section" in code or copy.

## 9. Rationale, Context & Architecture Decisions (ADRs)

- **Sidebar buttons + keyboard shortcuts** (user decision): reuses the proven
  canvas-handle imperative pattern (`deleteSelectionOrBlock`), is the shortest
  testable path, and avoids drag-handle pointer/overlay complexity on the first
  iteration. Drag handles remain a possible follow-up — `data-drag-handle` is
  already purifier-allowlisted, so nothing is foreclosed.
- **Pure `moveWpBlock(editor, direction)` module**: mirrors `duplicateWpBlock`
  in `wp-inline-toolbar-state.ts` (depth-1 top-level block semantics) so the
  logic is unit-testable headlessly, matching the repo's co-located-test
  convention.
- **No ADR**: fails the triple gate (easily reversible, unsurprising, no
  significant trade-off between evaluated alternatives).
- **No backend work**: verified purifier allowlist (`text-align`, `style`) and
  opaque-HTML content storage make alignment + reordering storage-safe by
  construction.
