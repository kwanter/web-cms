# WP Editor UI Layout Fix Plan

## Goal
Fix messed-up WordPress-like Post/Page editor UI: overlap, overextension, sidebar/canvas/topbar containment, responsive behavior.

## Scope
Frontend layout only unless verification proves backend/content markup causes layout breakage.

Primary files:
- frontend/src/components/cms/wp-editor/wp-editor-screen.tsx
- frontend/src/components/cms/wp-editor/wp-editor-topbar.tsx
- frontend/src/components/cms/wp-editor/wp-editor-canvas.tsx
- frontend/src/components/cms/wp-editor/wp-block-canvas.tsx
- frontend/src/components/cms/wp-editor/wp-editor-sidebar.tsx
- frontend/src/components/cms/wp-editor/wp-list-view-panel.tsx
- frontend/src/components/cms/wp-editor/sidebar/*.tsx
- frontend/src/app/globals.css

## Evidence so far
- Repo confirmed: /Users/macbook/Developer/php/web-cms
- Tailwind docs confirm local overflow handling pattern: `min-w-0`, `w-full`, `overflow-hidden`, `overflow-x-auto`, fixed side columns with `shrink-0` only where safe.
- Project reference says root cause pattern: fixed side panels mounted too early + missing containment.
- Current code still has likely issues:
  - grid uses `lg:grid-cols-[auto_minmax(0,1fr)_auto]` while inspector is hidden until `xl` and list panel hidden until `2xl`, leaving auto columns + responsive overlays in same grid structure.
  - mobile/drawer overlays are rendered inside grid flow siblings; fixed elements should be outside grid impact or rendered via portal-like fixed wrappers.
  - sidebar inner content has fixed `h-[calc(100vh-10rem)]`; can clip/misalign when topbar wraps.
  - topbar action group can still create compression/visual clutter.
  - inspector controls use dense grids (`grid-cols-3`) that can overflow in 320px side panels if button labels are long.
  - canvas card has generous padding and `max-w-5xl`; okay on wide screens, risky under fixed side panels unless available width is enforced.

## Root-cause hypothesis
UI is messed up because layout has two competing models:
1. grid columns for editor/list/inspector
2. fixed overlay drawers for smaller breakpoints

At some widths these coexist poorly: side panels hidden/fixed but still conceptually wired as grid siblings; topbar wraps; available center width shrinks; child controls/tables/images force horizontal expansion.

## Fix strategy
Switch to a safer WordPress-like shell:
- topbar = sticky full-width, constrained, no horizontal page growth
- workspace = flex/grid container with one center canvas and optional side rails only at large enough widths
- drawers = fixed overlays below desktop breakpoints, not layout columns
- every flexible child gets `min-w-0`
- only content that may exceed width (tables/media/toolbars) gets local `overflow-x-auto`

## Tasks

### 1. Baseline visual repro
Run frontend dev server.
Use Chrome DevTools at widths: 1280, 1440, 1536, 1920.
Check routes:
- /cms/dashboard/posts/new
- /cms/dashboard/pages/new
If auth blocks, use DOM smoke test + screenshot after authenticated session if available.
Measure:
- `document.scrollingElement.scrollWidth <= document.documentElement.clientWidth`
- bounding boxes for topbar, main canvas, list panel, inspector.

### 2. Normalize workspace layout
File: wp-editor-screen.tsx
Change grid breakpoint logic:
- default/mobile/tablet: single center column only; side panels are fixed drawers.
- xl: center + inspector only.
- 2xl: list + center + inspector.
Suggested container:
- root: `min-h-screen w-full overflow-x-hidden bg-slate-100`
- workspace: `mx-auto flex w-full max-w-[1800px] min-w-0 gap-4 overflow-hidden px-3 py-4 lg:px-4`
- list rail: visible only `2xl:block`
- center: `min-w-0 flex-1 overflow-hidden`
- inspector rail: visible only `xl:block`
Avoid grid auto columns at `lg`.

### 3. Split side rail vs drawer rendering
Files:
- wp-editor-sidebar.tsx
- wp-list-view-panel.tsx
Goal: component renders:
- desktop rail only at allowed breakpoint
- fixed drawer only below breakpoint
- no accidental duplicate visible panels
- overlay z-index below panel, above editor
- inner content uses `min-h-0 flex-1 overflow-y-auto`, not brittle fixed heights.

Inspector:
- rail: `hidden xl:flex xl:w-80 2xl:w-96 shrink-0`
- drawer: `xl:hidden fixed right-0 top-0 h-dvh w-[min(92vw,420px)]`

List View:
- rail: `hidden 2xl:flex 2xl:w-72 shrink-0`
- drawer: `2xl:hidden fixed left-0 top-0 h-dvh w-[min(88vw,360px)]`

### 4. Harden topbar
File: wp-editor-topbar.tsx
- keep 3 zones but avoid overlap:
  - left controls shrink safely
  - center pill hidden on very small screens or moved to second row
  - right actions horizontally scroll only inside action group
- ensure buttons use `shrink-0`
- add `min-w-0` to all zones.

### 5. Harden canvas/content
Files:
- wp-editor-canvas.tsx
- wp-block-canvas.tsx
- globals.css
Rules:
- canvas wrapper: `w-full min-w-0 max-w-full overflow-hidden`
- editor content: `max-w-full min-w-0 overflow-x-auto`
- tables: local scroll container / `display:block; overflow-x:auto; max-width:100%` if necessary
- images/iframes: `max-width:100%; height:auto`
- TipTap ProseMirror root: `min-width:0; overflow-wrap:anywhere` where safe.

### 6. Harden sidebar controls
Files under sidebar/
- replace dense `grid-cols-3` with `grid-cols-2` or responsive `grid-cols-2 2xl:grid-cols-3` inside narrow sidebars.
- add `min-w-0`, `truncate`, `overflow-hidden` to headers/button labels.
- ensure input/button groups do not exceed panel width.

### 7. Verify
Commands:
- `cd frontend && pbun build`
- `cd frontend && bunx eslint "src/components/cms/wp-editor/**/*.{ts,tsx}" "src/app/cms/dashboard/**/{new-wp,edit-wp}/page.tsx"`
- `git diff --check`
Browser:
- no horizontal page scroll at 1280/1440/1536/1920
- inspector doesn't overextend
- list view doesn't push canvas at <2xl
- post + page editor both usable
- tables/images scroll locally, not page.

### 8. Record
- log AtlasMemory decision after changes
- if new reusable layout lesson found, patch web-cms reference.

## Acceptance criteria
- Post editor and page editor layout stable.
- No overlapping topbar/sidebar/canvas.
- No page-level horizontal overflow.
- Side panels behave as drawers below their desktop breakpoints.
- Build passes.
- Targeted wp-editor lint passes or failures clearly pre-existing/unrelated.
