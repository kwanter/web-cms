---
title: Editor Link Picker Renders as a Toolbar Row (fixes cramped toolbar)
version: 1.0
date_created: 2026-09-21
status: Draft
upstream_prd: none (user brief + screenshot; PRD bypassed per AGENTS.md policy)
target_plan: /plan/plan-feature-editor-link-picker-row-v1.0.md
---

# Technical Specification: Editor Link Picker as a Toolbar Row

## 1. Purpose & Scope

When the **Tautan** (link) button is used in the post/page editor inline toolbar, the
URL picker opens as an absolutely-positioned `w-72` (288px) dropdown **inside** the
toolbar's `overflow-x-auto` button row (`wp-inline-toolbar.tsx:356`), anchored to the
link button near the row's right end. Absolutely-positioned descendants contribute to
an `overflow-x-auto` ancestor's scrollable overflow, so:

1. A horizontal scrollbar appears on the toolbar row (user screenshot).
2. The URL input is partially clipped — the operator must scroll the toolbar
   horizontally to reach the input they just opened.

The row is also already crowded at narrower widths (the "Kapital…" select label
truncates).

**Fix direction (user decision, 2026-09-21): "Baris di bawah toolbar"** — lift the
panel out of the scrolling row and render it as a **full-width sibling row directly
below the button row**, inside the existing outer `flex-col overflow-visible`
wrapper. No absolute positioning, no portal.

Verified codebase facts:

- `LinkInsertPicker` (`wp-inline-toolbar.tsx:217-281`) owns all picker state
  (`open`, `href`, `newTab`) and renders BOTH the toggle `ToolButton` and the
  absolute dropdown.
- It is placed inside the scrolling row at line 433, between the image button and
  the separate "Lepas tautan" `ToolButton` (line 434, `Link2Off`).
- The outer wrapper (line 352-355) is `sticky top-16 z-30 flex max-w-full flex-col
  items-center gap-2 overflow-visible` — already suitable for stacking a second row.
- The caret guard (lines 324-339) observes the wrapper with a `ResizeObserver` and
  recomputes `--wp-toolbar-offset` from live height, so a dynamically taller toolbar
  is compensated automatically.

### 1.1 Out of Scope

- The "Kapital…" select label truncation (pre-existing crowding; `[Assumed /
  Backlog]` — candidate follow-up: shorten the label or iconify).
- Floating-popover and flex-wrap alternatives (rejected — see §9).
- Any change to table tools row, caret-guard mechanism, or sanitizer behavior.
- Link behavior changes (normalization rules, target/rel handling stay identical).

### 1.2 Open Questions & Assumptions

- **ASSUMPTION:** "Too cramped" = the horizontal scrollbar + clipped picker shown
  in the user's screenshot when the link panel opens.
- **ASSUMPTION:** Close behaviors keep parity with the current dropdown: panel
  closes on Terapkan / Lepas tautan / re-clicking the Tautan button; there is
  intentionally NO new Escape or outside-click handling (none exists today).
- **CLARIFICATION RESOLVED:** presentation = full-width row below the toolbar
  (user decision, 2026-09-21).

## 2. Definitions & Domain Model (Aligned with `CONTEXT.md`)

- **Toolbar row**: The horizontally-scrollable button strip
  (`overflow-x-auto`, marked `data-wp-toolbar-row` by this spec — the test seam).
- **Picker panel**: The URL input UI (title, input, validation warning, new-tab
  checkbox, Lepas tautan/Terapkan buttons), previously an absolute dropdown.
- **Caret guard**: The `ResizeObserver`-driven `--wp-toolbar-offset` mechanism
  (`wp-inline-toolbar.tsx:324-339`) keeping the caret above the sticky toolbars.
  These are implementation/UI vocabulary, not new domain glossary entries
  (CONTEXT.md untouched — lazy creation rule).

## 3. Requirements, Constraints & Guidelines

- **REQ-001**: When open, the picker panel MUST render as a full-width sibling row
  directly below the toolbar row (child of the outer flex-col wrapper) and MUST NOT
  be a DOM descendant of the `overflow-x-auto` toolbar row.
- **REQ-002**: With the panel open, the toolbar row itself must be structurally
  unchanged (same classes/children as when closed); the panel must not contribute
  horizontal overflow to it.
- **REQ-003**: All existing picker behaviors are preserved verbatim:
  prefill `href`/`newTab` from the active link's attributes on open; `href`
  normalization via `normalizeEditorLinkHref`; invalid-URL warning; Enter applies;
  "Buka di tab baru" → `target: "_blank", rel: "noopener"`; Terapkan disabled until
  normalized; panel "Lepas tautan" disabled unless `editor.isActive("link")` and
  performs `unsetLink` + close.
- **REQ-004**: Toggle parity: the Tautan button opens/closes the panel; its active
  style is `panelOpen || editor.isActive("link")`.
- **REQ-005**: After Terapkan or panel Lepas tautan, the editor is focused with the
  selection preserved (existing `chain().focus()` behavior).
- **REQ-006**: The caret guard keeps working across panel open/close (the existing
  `ResizeObserver` must observe the height change; no changes to its mechanism).
- **SEC-001**: Link href validation/normalization is unchanged — no new URL paths,
  no weakening of `normalizeEditorLinkHref`.
- **CON-001**: No new npm dependencies; no portal/render-layer additions.
- **CON-002**: The sticky stacking (z-30), backdrop, and caret-guard mechanism are
  untouched; only panel placement/state ownership change.
- **CON-003**: `WpInlineToolbar` remains the only touched file (plus its test);
  table tools, slash inserter, and canvas are out of bounds.

## 4. Interfaces & Data Contracts

### 4.1 Component Contract (surgical refactor, same file)

```tsx
// wp-inline-toolbar.tsx

// The scrolling row is marked as the test seam:
<div data-wp-toolbar-row className="inline-flex max-w-full items-center gap-1 overflow-x-auto ...">
  {/* ...existing buttons... */}
  <ToolButton label="Tautan" active={linkPanelOpen || editor.isActive("link")} onClick={toggleLinkPanel}>
    <Link2 className="size-4" />
  </ToolButton>
  {/* "Lepas tautan" ToolButton unchanged */}
  {/* ... */}
</div>

{/* REQ-001: sibling row — NOT inside the scrolling row */}
{linkPanelOpen ? (
  <div className="w-full max-w-full rounded-xl border border-slate-200 bg-white p-3 shadow-md shadow-slate-900/5">
    {/* existing panel content, unchanged JSX */}
  </div>
) : null}
```

```tsx
// State ownership moves UP into WpInlineToolbar (LinkInsertPicker dissolves):
const [linkPanelOpen, setLinkPanelOpen] = useState(false);
const [linkHref, setLinkHref] = useState("");
const [linkNewTab, setLinkNewTab] = useState(false);

function toggleLinkPanel(): void; // prefills from editor.getAttributes("link") when opening (REQ-003/004)
function applyLink(): void;       // unchanged body of the current apply()
function closeLinkPanel(): void;  // setLinkPanelOpen(false)
```

- `LinkInsertPicker` is dissolved; the `ToolButton` stays in the row, the panel JSX
  moves to the sibling row. No exported API changes (`WpInlineToolbar` signature
  untouched).

### 4.2 Data Storage Schema

No data/storage change. Links are still stored inside `contentHtml` via TipTap
`setLink` and pass through the existing purifier pipeline.

## 5. Acceptance Criteria & Testable Behaviors

- **AC-001**: Given the editor focused, When the Tautan button is clicked, Then the
  URL input renders and `input.closest("[data-wp-toolbar-row]")` is `null`.
- **AC-002**: Given the panel open, When the toolbar row is inspected, Then the row
  contains no input/panel descendant and keeps its `overflow-x-auto` class (panel
  cannot add horizontal overflow to it).
- **AC-003**: Given a URL typed and Enter pressed (or Terapkan clicked), Then
  `editor.isActive("link")` is true with the normalized href, and the panel is
  closed (input removed from the document).
- **AC-004**: Given an invalid href (e.g. `javascript:alert(1)` or garbage), Then
  the warning paragraph renders and Terapkan is disabled.
- **AC-005**: Given "Buka di tab baru" checked, When applied, Then the link attrs
  contain `target: "_blank"` and `rel: "noopener"`.
- **AC-006**: Given the cursor inside an existing link, When the panel opens, Then
  `href`/`newTab` are prefilled from the link attributes.
- **AC-007**: Given the panel open, When the Tautan button is clicked again, Then
  the panel closes.
- **AC-008**: Given a link active, When the panel's "Lepas tautan" is clicked, Then
  the link is removed and the panel closes; the row's separate "Lepas tautan"
  ToolButton behavior is unchanged.
- **AC-009**: Given the panel opens and closes, Then `--wp-toolbar-offset` on
  `document.documentElement` changes to reflect the new toolbar height (caret guard
  intact). Implementation note: jsdom lacks `ResizeObserver` — the test stubs it
  (allowed mock) or asserts via the observer callback invoked manually.

## 6. Test Automation Strategy & Pre-Agreed Test Seams (TDD Blueprint)

### 6.1 Pre-Agreed Test Seams Matrix

| Requirement | Test Seam (Public Boundary) | Test Level | Mocking Rules |
|---|---|---|---|
| REQ-001/002, AC-001/002/007 | `WpInlineToolbar` rendered with a real headless TipTap `Editor` (jsdom) — new file `wp-inline-toolbar.test.tsx` | Component | **Real Editor instance** (pattern: `wp-block-move.test.ts`); `ResizeObserver` stub allowed (jsdom lacks it) |
| REQ-003, AC-003/004/005/006/008 | Same component test, driving the real panel | Component | Real editor; no editor mocks (the current `wp-inline-toolbar-state.test.ts` fake-chain pattern stays for state helpers only) |
| REQ-005/006, AC-009 | Caret guard via `document.documentElement.style.getPropertyValue("--wp-toolbar-offset")` | Component | ResizeObserver stub invoking the callback manually |
| Regression: table tools row | Existing behaviors untouched — full suite | Suite | — |

### 6.2 Mocking & Isolation Boundaries

- **Real Implementation:** real TipTap `Editor` (StarterKit + Link) — `setLink`,
  `unsetLink`, `isActive`, `getAttributes` run for real; `useToolbarTick` subscribes
  to real editor events.
- **Allowed Mocks:** `ResizeObserver` (jsdom gap); `matchMedia` if surfaced.
- **Prohibited:** mocking the editor instance (the previous fake-chain pattern is
  for pure state helpers only, not for this component), mocking `normalizeEditorLinkHref`.

## 7. Project Structure & Executable Commands

- **Target Directories:** `frontend/src/components/cms/wp-editor/wp-inline-toolbar.tsx`
  (only production file touched), `frontend/src/components/cms/wp-editor/wp-inline-toolbar.test.tsx` (new)
- **Build Command:** `npm run build` (frontend)
- **Test Command:** `npm run test`
- **Typecheck Command:** `npm run typecheck`
- **Lint Command:** `npm run lint`

## 8. Implementation Guardrails (Three-Tier System)

- **Always do:** RED first at the component seam; keep the `ToolButton` row
  composition order unchanged; preserve Indonesian UI labels verbatim ("Tautan",
  "Lepas tautan", "Terapkan", "Buka di tab baru"); run full suite + typecheck + lint.
- **Ask first:** adding Escape/outside-click handling (new behavior — parity says
  no); touching the caret-guard mechanism; extracting the panel to a new file.
- **Never do:** add `@ts-ignore`/`eslint-disable`; change `normalizeEditorLinkHref`;
  introduce a portal/library; alter the table tools row; ship with the panel still
  inside the scrolling row.

## 9. Rationale, Context & Architecture Decisions (ADRs)

- **Row-below-toolbar (user decision)** beats (a) a portalled floating popover
  (needs position tracking, scroll/resize repositioning, click-outside — the most
  code, and covers the text being edited) and (b) `flex-wrap` on the button row
  (changes the single-row toolbar design in all states). The outer `flex-col
  overflow-visible` wrapper already exists, and the caret guard self-adapts to
  height changes via `ResizeObserver` — the platform was practically built for
  this fix.
- **State lifts up** because the panel and its trigger can no longer live in one
  component once they sit in different layout rows; `LinkInsertPicker` dissolves
  into `WpInlineToolbar` (surgical, single-file).
- **No ADR**: fails the triple gate (easily reversible, unsurprising, no real
  architectural trade-off).
- **Related backlog** (out of scope): "Kapital…" label truncation; floating
  toolbar `overflow-x-auto` ergonomics on very narrow screens.
