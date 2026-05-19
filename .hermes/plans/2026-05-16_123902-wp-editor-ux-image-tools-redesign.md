# WP Post/Page Editor UX + Advanced Image Tools Redesign Implementation Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task. Keep all changes in shared WP editor components so both post and page editors inherit the redesign.

**Goal:** Redesign the WordPress-like post/page editor UX/UI and add advanced image editing tools beyond basic alt/title/size controls.

**Architecture:** Keep `WpEditorScreen` as the shell orchestrator; create focused editor UI modules for topbar, left navigator/inserter, canvas, inspector sidebar, and image controls. Extend the existing TipTap image node attrs and Block Settings flow; do not fork post/page routes. Prefer progressive disclosure: essential controls visible, advanced image controls grouped in accordion-like sections.

**Tech Stack:** Next.js 16, React 19 ref prop pattern, TipTap/ProseMirror, shadcn-style UI components, Tailwind CSS, Laravel backend sanitizer/persistence tests.

---

## Current UX Score

Refactoring UI: 6/10
- Good: functional topbar/sidebar/list view; typography acceptable; build passes.
- Gaps: weak workspace hierarchy, sidebar cramped, List View floats over content, canvas lacks focus states, image controls too basic, no crop/aspect workflow, no clear selected-image affordance.

UX Heuristics: 6/10
- Good: visible save status, settings toggle, list navigation.
- Gaps: low recognition for image tools, weak system feedback when image updates, no grouped advanced controls, no direct preview for alignment/size variants, no undo-like safe reset for image edits.

Target: 9/10 after implementation.

---

## Design Direction

Implement a 3-zone editor workspace:

1. Top command bar
   - Left: Back, Add block, List View
   - Center: document title/type/status crumb
   - Right: Saved state, Preview, Publish, Settings
   - Better visual hierarchy: white/blur bar, tighter controls, clear active states.

2. Main editor area
   - Optional left List View rail when open, not a floating overlay.
   - Center canvas constrained to readable width, premium whitespace, selected node highlight.
   - Canvas card background subtle, no dashed-border feel.

3. Right inspector sidebar
   - Header shows active tab + selected block summary.
   - Document tab: metadata.
   - Block tab: contextual controls.
   - Image block: advanced grouped controls.

Advanced image tools:
- Preview card with current image, dimensions, alignment state.
- Alt/title/caption fields.
- Alignment presets: none/left/center/right/wide/full.
- Size presets: thumbnail/medium/large/full/custom.
- Width/height with lock-aspect toggle.
- Border radius presets.
- Link URL + target toggle.
- Replace/remove.
- Reset image formatting.
- Optional crop UI plan stub if full crop is too large for first pass: store `objectFit`, `objectPosition`, `aspectRatio` attrs and provide visual crop presets.

---

## Acceptance Criteria

- Post editor routes and page editor routes share the same redesigned UI.
- List View opens as a stable left rail on desktop, drawer on mobile.
- Settings gear toggles right inspector reliably.
- Selected blocks have visible canvas focus highlight.
- Image block exposes advanced tools:
  - alt, title, caption helper/field strategy
  - alignment presets
  - size preset/custom dimensions
  - aspect lock
  - border radius
  - link URL/target
  - object fit / position / aspect ratio crop-like controls
  - replace/remove/reset
- Saved HTML preserves safe image attrs/classes/styles/links required by advanced tools.
- Sanitizers strip unsafe URL/event attrs.
- `bun run build`, WP editor state tests, relevant lint, Laravel persistence tests pass.

---

## Task 1: Establish Baseline + Visual Inventory

**Objective:** Capture current implementation state before changing UI.

**Files:**
- Read: `frontend/src/components/cms/wp-editor/wp-editor-screen.tsx`
- Read: `frontend/src/components/cms/wp-editor/wp-editor-topbar.tsx`
- Read: `frontend/src/components/cms/wp-editor/wp-editor-sidebar.tsx`
- Read: `frontend/src/components/cms/wp-editor/wp-list-view-panel.tsx`
- Read: `frontend/src/components/cms/wp-editor/sidebar/block-settings.tsx`
- Read: `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx`
- Read: `frontend/src/app/globals.css`

**Steps:**
1. Run:
   ```bash
   cd /Users/macbook/Developer/php/web-cms/frontend
   bun run test -- wp-editor-state
   bunx eslint "src/components/cms/wp-editor/**/*.{ts,tsx}" src/lib/sanitize-html.ts
   ```
2. Confirm baseline: tests pass; only known warnings acceptable.
3. If app server available, open post/page WP editor and capture quick visual notes.

**Expected:** baseline green before redesign.

---

## Task 2: Add Image Attribute Model for Advanced Tools

**Objective:** Extend typed image attrs so advanced controls can update TipTap state safely.

**Files:**
- Modify: `frontend/src/components/cms/wp-editor/wp-editor-state.ts`
- Modify: `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx`
- Test: `frontend/src/components/cms/wp-editor/wp-editor-state.test.ts`

**Image attrs to support:**
```ts
export type WpImageAttrs = {
  src?: string;
  alt?: string;
  title?: string;
  width?: string | number;
  height?: string | number;
  class?: string;
  style?: string;
  href?: string;
  target?: "_blank" | "_self";
  rel?: string;
  caption?: string;
  aspectRatio?: string;
  objectFit?: "contain" | "cover" | "fill";
  objectPosition?: string;
  borderRadius?: string;
};
```

**Steps:**
1. Update `WpImageAttrs` type.
2. Extend `WpImage.addAttributes()` for new fields.
3. Render safe style fragments only from controlled attrs. Do not pass arbitrary style blindly from user input.
4. Add tests for `getBlockLabel` / outline image attrs if needed.

**Verification:**
```bash
bun run test -- wp-editor-state
bunx eslint src/components/cms/wp-editor/wp-editor-state.ts src/components/cms/wp-editor/wp-block-canvas.tsx
```

---

## Task 3: Create Advanced Image Settings Component

**Objective:** Split current image UI out of `block-settings.tsx` into a focused, reusable component.

**Files:**
- Create: `frontend/src/components/cms/wp-editor/sidebar/image-settings.tsx`
- Modify: `frontend/src/components/cms/wp-editor/sidebar/block-settings.tsx`

**Component contract:**
```ts
type ImageSettingsProps = {
  block: WpSelectedBlock;
  canvasRef: RefObject<WpBlockCanvasHandle | null>;
  onReplaceImage: () => void;
};
```

**UI sections:**
1. Preview + quick actions
2. Text metadata: alt/title/caption
3. Layout: align/size preset/custom dimensions/aspect lock
4. Style: border radius/object fit/object position/aspect ratio
5. Link: URL/open in new tab
6. Danger: reset/remove

**Design requirements:**
- Use labels with helper text.
- Use compact segmented buttons for presets.
- Use section headers; avoid one long flat form.
- Use clear selected state for presets.

**Verification:**
```bash
bunx eslint frontend/src/components/cms/wp-editor/sidebar/image-settings.tsx frontend/src/components/cms/wp-editor/sidebar/block-settings.tsx
```

---

## Task 4: Implement Image Preset Logic

**Objective:** Make advanced controls change the selected image without unsafe DOM mutation.

**Files:**
- Modify: `frontend/src/components/cms/wp-editor/sidebar/image-settings.tsx`
- Modify: `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx`

**Rules:**
- Alignment preset updates image `class` with one of:
  - `alignnone`, `alignleft`, `aligncenter`, `alignright`, `alignwide`, `alignfull`
- Size presets update width/height:
  - thumbnail: width 150
  - medium: width 300
  - large: width 1024
  - full: unset width/height
  - custom: user values
- Aspect lock:
  - if natural dimensions unknown, lock only preserves entered ratio after both fields exist.
- Reset:
  - clears width/height/style/borderRadius/aspectRatio/objectFit/objectPosition/href/target/rel and class → `alignnone`.

**Verification:**
Manual: select image → change each preset → selected image preview/canvas updates instantly.

---

## Task 5: Add Link Wrapping Strategy for Images

**Objective:** Allow image link URL/target while preserving sanitizer safety.

**Preferred approach:** Store link attrs on image node (`href`, `target`, `rel`) and render via custom image HTML serialization if feasible. If TipTap image extension cannot render wrapping `<a>` cleanly without NodeView complexity, phase 1 stores link attrs and uses sanitizer/persistence tests; phase 2 adds NodeView/HTML renderer.

**Files:**
- Modify: `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx`
- Modify: `frontend/src/lib/sanitize-html.ts`
- Modify: `backend/config/purifier.php`
- Test: `backend/tests/Feature/WpEditorContentPersistenceTest.php`

**Safety:**
- Allow only `http`, `https`, `/relative`, `mailto`, `tel` where already safe.
- Force `rel="noopener noreferrer"` when `target="_blank"`.
- Strip `javascript:` and event handlers.

**Verification:**
```bash
cd /Users/macbook/Developer/php/web-cms/backend
php artisan test --filter=WpEditorContentPersistenceTest
```

---

## Task 6: Redesign Editor Workspace Layout

**Objective:** Replace ad-hoc flex layout with polished 3-zone workspace.

**Files:**
- Modify: `frontend/src/components/cms/wp-editor/wp-editor-screen.tsx`
- Modify: `frontend/src/components/cms/wp-editor/wp-editor-canvas.tsx`
- Modify: `frontend/src/components/cms/wp-editor/wp-list-view-panel.tsx`
- Modify: `frontend/src/components/cms/wp-editor/wp-editor-sidebar.tsx`

**Layout target:**
```tsx
<div className="min-h-screen bg-slate-100 text-slate-950">
  <WpEditorTopbar ... />
  <div className="mx-auto grid max-w-[1800px] grid-cols-[auto_minmax(0,1fr)_auto] gap-4 px-4 py-4">
    <WpListViewPanel variant="rail" ... />
    <main className="min-w-0">...</main>
    <WpEditorSidebar ... />
  </div>
</div>
```

**Rules:**
- Desktop List View = left rail occupying layout space.
- Mobile List View = drawer.
- Sidebar = desktop right rail, mobile drawer.
- Canvas remains centered and readable.

**Verification:**
- Resize desktop/mobile.
- Toggle list/sidebar; no overlap with topbar/canvas.

---

## Task 7: Redesign Topbar as Command Bar

**Objective:** Improve editor orientation + action hierarchy.

**Files:**
- Modify: `frontend/src/components/cms/wp-editor/wp-editor-topbar.tsx`

**Design:**
- Back icon in ghost button.
- Add block/List View buttons grouped left.
- Center crumb: `WP Editor / Post|Page / Draft|Published`.
- Save status with subtle pill.
- Preview secondary; Publish primary.
- Settings gear as icon button with active state.

**UX:**
- Add accessible labels/tooltips.
- Keep text labels where space allows; icon-only only on small screens.

**Verification:**
```bash
bunx eslint frontend/src/components/cms/wp-editor/wp-editor-topbar.tsx
```

---

## Task 8: Redesign Sidebar Inspector

**Objective:** Make sidebar feel like WordPress inspector, clearer + more powerful.

**Files:**
- Modify: `frontend/src/components/cms/wp-editor/wp-editor-sidebar.tsx`
- Modify: `frontend/src/components/cms/wp-editor/sidebar/document-settings.tsx`
- Modify: `frontend/src/components/cms/wp-editor/sidebar/block-settings.tsx`
- Create/Modify: `frontend/src/components/cms/wp-editor/sidebar/image-settings.tsx`

**Design:**
- Sticky header with close button on mobile.
- Tabs below header.
- Section cards with 16px padding, 12px gap.
- Selected block summary card: icon, label, type, position.
- Empty state: clear instruction + button to open List View.

**Verification:**
Manual: select paragraph, heading, image, table; sidebar updates with relevant controls.

---

## Task 9: Improve Canvas Visual Design + Selection States

**Objective:** Make editing feel premium and clear.

**Files:**
- Modify: `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx`
- Modify: `frontend/src/app/globals.css`

**CSS additions:**
```css
.wp-editor-canvas {
  caret-color: rgb(37 99 235);
}
.wp-editor-canvas .ProseMirror-selectednode,
.ProseMirror-selectednode {
  outline: 2px solid rgb(59 130 246);
  outline-offset: 4px;
  border-radius: 0.75rem;
}
.wp-editor-image-frame { ... }
```

**Design:**
- Remove dashed canvas wrapper.
- Use white paper card on slate background.
- Add subtle content max-width + generous vertical padding.
- Add selected image/table highlight.

**Verification:**
Manual: click blocks/images/tables; selected state visible.

---

## Task 10: Add Image NodeView or Resizable Tooling

**Objective:** Provide better advanced image editing experience.

**Docs checked:** Context7 TipTap docs confirm React NodeViews use `updateAttributes`; Tiptap docs include resizable image node view examples with `onCommit` persisting width/height.

**Files:**
- Create: `frontend/src/components/cms/wp-editor/image-node-view.tsx` if using React NodeView
- Modify: `frontend/src/components/cms/wp-editor/wp-block-canvas.tsx`
- Modify: `frontend/src/app/globals.css`

**Option A (preferred if fast):** React NodeView
- Use `ReactNodeViewRenderer`.
- Render image inside figure-like frame.
- Show small overlay toolbar when selected:
  - align left/center/right
  - replace
  - resize handles or width presets
- Call `updateAttributes` for edits.

**Option B (fallback):** Sidebar-first advanced controls
- Keep image node simple.
- Add CSS selected state + sidebar advanced controls.
- No drag handles yet.

**Acceptance:** At minimum, sidebar controls must be complete; drag resize can be next phase only if risk high.

---

## Task 11: Update Sanitizer + Persistence Tests

**Objective:** Ensure advanced image attrs survive safely.

**Files:**
- Modify: `frontend/src/lib/sanitize-html.ts`
- Modify: `backend/config/purifier.php`
- Modify: `backend/tests/Feature/WpEditorContentPersistenceTest.php`

**Add regression content:**
```html
<figure class="wp-block-image alignwide">
  <a href="https://example.com" target="_blank" rel="noopener noreferrer">
    <img class="alignwide rounded-lg" src="/storage/posts/editor/image.jpg" alt="Alt" title="Title" width="300" height="200" style="aspect-ratio: 3 / 2; object-fit: cover; object-position: center; border-radius: 12px;" />
  </a>
  <figcaption>Caption</figcaption>
</figure>
<img src="javascript:alert(1)" onerror="alert(1)" />
```

**Assertions:**
- Safe attrs remain.
- `javascript:` stripped.
- `onerror` stripped.
- Unsafe arbitrary styles stripped if not allowlisted.

**Verification:**
```bash
cd /Users/macbook/Developer/php/web-cms/backend
php artisan test --filter=WpEditorContentPersistenceTest
./vendor/bin/pint --test config/purifier.php tests/Feature/WpEditorContentPersistenceTest.php
```

---

## Task 12: Add/Update Frontend Tests

**Objective:** Lock core state logic so List View and image attrs stay stable.

**Files:**
- Modify: `frontend/src/components/cms/wp-editor/wp-editor-state.test.ts`

**Tests:**
- Outline labels for images include `alt`.
- Outline positions from editor doc are real if practical to unit-test.
- Image attrs type handling includes width/height/class/title.
- Reset helper if extracted.

**Verification:**
```bash
cd /Users/macbook/Developer/php/web-cms/frontend
bun run test -- wp-editor-state
```

---

## Task 13: Full Verification Matrix

**Objective:** Prove redesign works for both post and page editors.

**Commands:**
```bash
cd /Users/macbook/Developer/php/web-cms/frontend
bun run test -- wp-editor-state
bunx eslint "src/components/cms/wp-editor/**/*.{ts,tsx}" src/lib/sanitize-html.ts
python3 - <<'PY'
import pathlib, shutil
p=pathlib.Path('.next')
if p.exists(): shutil.rmtree(p)
PY
bun run build

cd /Users/macbook/Developer/php/web-cms/backend
php artisan test --filter=WpEditorContentPersistenceTest
./vendor/bin/pint --test config/purifier.php tests/Feature/WpEditorContentPersistenceTest.php app/Http/Controllers/Api/V1/Admin/UploadController.php
```

**Manual smoke:**
1. Post new WP editor: insert image → edit advanced fields → save → reload → fields/HTML remain.
2. Page new WP editor: same.
3. List View open/close on desktop/mobile.
4. Settings gear open/close on desktop/mobile.
5. Select image/table/heading/paragraph via canvas + List View; sidebar correct.
6. Unsafe image URL/event payload stripped after save.

---

## Rollback Strategy

If NodeView/resizable tool causes instability:
1. Keep advanced sidebar controls.
2. Remove NodeView extension changes.
3. Preserve sanitizer/test updates only for attrs actively emitted.
4. Keep layout redesign independent from NodeView.

---

## Implementation Notes

- Do not fork post/page editor route logic.
- Avoid reading `canvasRef.current` during render; dereference only in handlers.
- Do not restore floating List View overlay on desktop; use layout rail.
- Avoid arbitrary user-entered `style` passthrough; generate controlled style from safe enum/preset fields.
- Keep classic editor fallback untouched.
- Update AtlasMemory after meaningful implementation.
