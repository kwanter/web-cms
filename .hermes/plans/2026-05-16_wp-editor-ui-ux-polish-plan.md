# WP Editor UI/UX Polish Plan

Date: 2026-05-16
Scope: frontend-only visual/UX polish for WP-like post/page editor.
Screenshots: post editor + page editor image block.

## Problem diagnosis

Current editor is functionally usable but visually messy:

1. Toolbar dominates content
   - Sticky inline toolbar is full-width inside canvas.
   - It overlaps visual reading flow and competes with document content.
   - Table toolbar can explode into many buttons.

2. Canvas spacing/rhythm is off
   - Editor card has large title/header zone + large blank content zone.
   - ProseMirror min-height is too tall and creates empty page feel.
   - Content, image, table, quick inserter do not share a clear grid.

3. Page/image block UX messy
   - Selected image is too large and left-biased.
   - Huge gap between image and quick inserter.
   - Separator line reads like random content divider.
   - Quick inserter appears detached from insertion point.

4. Inspector/sidebar too visually heavy
   - Header + tabs + nested card feel like card-inside-card.
   - Black-ish section dividers overpower form controls.
   - Long names/slugs still feel cramped/truncated.

5. Topbar action hierarchy noisy
   - Saved badge + Save button duplicate state.
   - Preview/Save/Publish compete visually.
   - Breadcrumb chip floats as isolated decorative element.

6. Global polish inconsistency
   - Too many border/shadow/radius weights.
   - Buttons have mixed heaviness.
   - Editor background layers compete.

## Target UX

Make it feel like a calm WordPress/Gutenberg-inspired writing workspace:

- Topbar: compact, predictable, one primary action.
- Workspace: clear 3-zone layout: list rail / centered canvas / inspector rail.
- Canvas: document-like page, content aligned to one column, balanced whitespace.
- Toolbar: compact contextual tool dock, not page-dominating.
- Inspector: light settings panel, less nested shadow, clearer groups.
- Quick inserter: contextual block inserter, close to insertion point, soft buttons.
- Media blocks: selected state clear but not aggressive; image constrained by content grid.

## Implementation phases

### Phase 1 — Canvas composition + vertical rhythm

Files:
- `frontend/src/components/cms/wp-editor/wp-editor-canvas.tsx`
- `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx`
- `frontend/src/app/globals.css`

Changes:
1. Reduce editor card visual weight:
   - radius `2rem` → `1.5rem` or `1.25rem`.
   - shadow `shadow-sm` only, no nested heavy card feel.
   - use softer border `border-slate-200/80`.
2. Make title/header compact:
   - reduce `px/py`: current `px-6 py-6 sm:px-10` → `px-5 py-5 sm:px-8`.
   - keep label small but less letterspaced.
3. Align body content to readable column:
   - body wrapper: `px-5 py-6 sm:px-8 lg:px-10`.
   - ProseMirror max line width around `72ch` for text while tables/images can use full content width.
4. Reduce empty vertical feel:
   - `.ProseMirror min-height: 48rem` → responsive `min-height: clamp(32rem, 62vh, 44rem)`.
   - editor attr `min-h-[520px]` → `min-h-[420px]` or rely on CSS.
5. Normalize block spacing:
   - `> * + * margin-top` from `1rem` → type-aware: paragraphs smaller, media/table larger.
   - images/table margin `1rem` → `1.25rem 0` but no accidental giant gaps.

Acceptance:
- Canvas no longer feels empty/overlarge.
- Text/table/image align to same visual grid.
- No horizontal page scroll.

### Phase 2 — Inline toolbar redesign

Files:
- `frontend/src/components/cms/wp-editor/wp-inline-toolbar.tsx`

Changes:
1. Convert toolbar from full-width bar to compact dock:
   - wrapper: `sticky top-[4.25rem] z-20 mb-3 inline-flex max-w-full overflow-x-auto rounded-xl border border-slate-200 bg-white/95 p-1 shadow-md`.
   - parent alignment: wrap in `div className="flex justify-center"` or toolbar self `w-fit max-w-full`.
2. Keep core tools visible; table tools become second row/secondary group only when in table:
   - Add `max-h` / horizontal scroll for table tools.
   - Use smaller buttons (`size=icon` where possible) with title/aria-label.
3. Group visually:
   - block select / undo-redo / marks / insert / table.
   - separators subtle `bg-slate-100`, not dominant.
4. Prevent content overlap:
   - toolbar should occupy document flow (`mb-3`) and never float over selected text.

Acceptance:
- Toolbar no longer covers content.
- Table toolbar no longer stretches canvas/sidebar.
- Mobile/narrow: toolbar scrolls locally.

### Phase 3 — Quick inserter cleanup

Files:
- `frontend/src/components/cms/wp-editor/wp-slash-inserter.tsx`
- `frontend/src/app/globals.css`

Changes:
1. Make quick inserter a soft contextual block, not a hard divider:
   - replace `border-t pt-4` with soft panel: `mt-6 rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 p-3`.
   - remove/soften long horizontal separator visual.
2. Use grid instead of uneven flex rows:
   - `grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5`.
   - buttons `justify-start`, `min-w-0`, labels truncate.
3. Tone down buttons:
   - variant ghost/outline softer, `bg-white`, `border-slate-200`, no black borders.
4. Reduce label noise:
   - `Quick inserter` less tracked; maybe `Add block`.

Acceptance:
- Inserter reads as helper, not content separator.
- Button grid balanced; no awkward 6+3 row.

### Phase 4 — Image/media block defaults + selected state

Files:
- `frontend/src/app/globals.css`
- maybe `frontend/src/components/cms/wp-editor/sidebar/image-settings.tsx` only if needed.

Changes:
1. Constrain default image display:
   - `.wp-editor-canvas figure.wp-block-image { max-width: min(100%, 720px); }`
   - `figure.aligncenter` centered; align classes respected.
   - Default inserted `alignnone` should not create huge left-biased image; consider `aligncenter` default if acceptable.
2. Add image block padding/selection breathing room:
   - selected outline offset okay, but ensure container has margin so blue outline not clipped.
3. Improve portrait image defaults:
   - max-height guard for oversized portrait images: `max-height: 520px; object-fit: contain;` unless width/height attrs explicitly set.
4. Keep advanced image controls untouched unless required.

Acceptance:
- Portrait image no longer dominates page.
- Selection outline clean, unclipped.
- Image insertion looks intentional by default.

### Phase 5 — Inspector visual de-clutter

Files:
- `frontend/src/components/cms/wp-editor/wp-editor-sidebar.tsx`
- `frontend/src/components/cms/wp-editor/sidebar/document-settings.tsx`
- `frontend/src/components/cms/wp-editor/sidebar/block-settings.tsx`
- `frontend/src/components/cms/wp-editor/sidebar/image-settings.tsx`

Changes:
1. Remove nested heavy card look:
   - sidebar itself is card; inner DocumentSettings wrapper should be flat or `bg-slate-50/50` without shadow.
2. Compact header/tabs:
   - reduce icon chip, header padding, tabs height.
   - tab active state lighter, no tan/pink heavy background.
3. Replace strong dividers:
   - black/strong dividers → `border-slate-100` or section cards with `space-y-4`.
4. Improve long field UX:
   - slug input `font-mono text-xs`, title tooltip optional, or full text visible on focus via horizontal scroll.
5. Keep scroll container visible/smooth.

Acceptance:
- Sidebar feels like tool panel, not competing document.
- Text does not visually overflow.
- Sections scan quickly.

### Phase 6 — Topbar hierarchy polish

Files:
- `frontend/src/components/cms/wp-editor/wp-editor-topbar.tsx`

Changes:
1. Clarify Save state:
   - If `saveState === saved`, keep `Saved` badge, make Save button secondary/disabled-ish or rename `Update`.
   - Publish remains primary.
2. Reduce breadcrumb prominence:
   - smaller chip or move nearer left context; no isolated floating feel.
3. Ensure Add block button actually focuses quick inserter/editor or remove if dead.
   - If kept, wire to focus editor/quick inserter anchor.
4. Keep action group scroll local.

Acceptance:
- One primary CTA: Publish.
- Save state understandable, no duplicate confusion.
- Topbar not crowded.

## Verification plan

1. Static checks
   - `cd /Users/macbook/Developer/php/web-cms/frontend`
   - `bunx eslint "src/components/cms/wp-editor/**/*.{ts,tsx}" "src/app/cms/dashboard/**/{new-wp,edit-wp}/page.tsx"`
   - `pbun build`
   - `git diff --check`

2. Browser layout checks
   - Start: `BACKEND_API_BASE_URL= pbun exec next dev --hostname 127.0.0.1 --port 3002`
   - Test viewports:
     - 1366x768 laptop
     - 1440x900 desktop
     - 1920x1080 wide
     - 1024x768 tablet-ish
   - On post/page editor routes, verify:
     - `document.scrollingElement.scrollWidth <= document.documentElement.clientWidth`
     - toolbar does not cover selected text
     - sidebar internal scroll only
     - quick inserter balanced
     - image selected state clean

3. Visual acceptance checklist
   - score target: Refactoring UI 8.5+/10, UX heuristics 8+/10.
   - no full-page horizontal overflow.
   - no sidebar/canvas overlap.
   - no toolbar over content.
   - no dead topbar buttons.

## Risk controls

- No backend changes.
- No sanitizer/persistence changes unless image default markup changes require it.
- Preserve existing classic editors/routes.
- Keep changes limited to WP editor components + CSS.
- Avoid changing document data model.

## Open question before execution

Default image alignment:
- Safer: keep `alignnone`, only CSS max-width/height cleanup.
- Better UX: make newly inserted images `aligncenter` by default.

Recommended default: keep `alignnone` for minimal data change; solve with CSS first.
