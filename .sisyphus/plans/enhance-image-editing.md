# Enhance TipTap Rich Text Editor with Image Editing Features

## TL;DR

> **Quick Summary**: Add image resize (drag handles + numeric dialog), alignment (left/center/right), client-side crop, and alt text editing to the TipTap rich text editor. Replace `@tiptap/extension-image` with `tiptap-extension-resize-image`, add `react-easy-crop` for cropping, and create custom dialogs for resize/alt-text editing.
> 
> **Deliverables**:
> - Image resize via drag handles (from `tiptap-extension-resize-image`)
> - Image resize via numeric dialog (custom component)
> - Image alignment buttons (left/center/right)
> - Client-side image crop (using `react-easy-crop`)
> - Alt text editing dialog on image click
> - Updated `sanitize-html.ts` to pass through new attributes
>
> **Estimated Effort**: Medium
> **Parallel Execution**: YES - 2 waves
> **Critical Path**: Task 1 → Task 2 → Task 3 → Task 5 → Task 7

---

## Context

### Original Request
User wants ALL image editing features in the CMS rich text editor: resize with drag handles AND a numeric dialog, alignment left/center/right, client-side crop, and alt text editing.

### Interview Summary
**Key Discussions**:
- Images are now visible in editor (bug fixed in previous session)
- User wants all features, not a subset
- Cannot use TipTap Pro (paid)
- Backend is stable — no backend changes

**Research Findings**:
- `tiptap-extension-resize-image` v1.3.3 extends `@tiptap/extension-image`, uses same `setImage` command
- The extension stores `containerStyle` and `wrapperStyle` as attributes (CSS style strings, NOT `data-*` attributes)
- Alignment uses `display: flex` (block) or `float: left` (inline) in `wrapperStyle`
- `sanitize-html.ts` already allows `style` attribute — alignment/resize attributes survive sanitization
- `react-easy-crop` v5.5.7 is the best crop library (mobile-friendly, zoom/rotate, 2 deps)

### Metis Review
**Identified Gaps** (addressed):
- `sanitize-html.ts` risk: Validated — `style` attribute is allowed, no `data-*` needed → NO changes needed
- Crop produces new image needing upload: Will use existing `onImageUpload` callback (takes `File`, returns `Promise<string>`)
- Legacy images without attributes: Extension handles gracefully — `parseHTML` reads `width` attr or falls back to `100%`
- Min/max resize constraints: Extension supports `minWidth` and `maxWidth` config options
- Undo after crop: Accepting orphaned files as out-of-scope; documented limitation

---

## Work Objectives

### Core Objective
Add comprehensive image editing capabilities (resize, align, crop, alt text) to the TipTap rich text editor used for CMS post/page editing.

### Concrete Deliverables
- `frontend/src/components/cms/rich-text-editor.tsx` — updated with new extension and toolbar controls
- `frontend/src/components/cms/image-resize-dialog.tsx` — new numeric resize dialog component
- `frontend/src/components/cms/image-crop-dialog.tsx` — new crop dialog component
- `frontend/src/components/cms/image-alt-dialog.tsx` — new alt text editing dialog component
- `frontend/package.json` — two new dependencies

### Definition of Done
- [ ] `cd frontend && npm run build` exits 0
- [ ] `cd frontend && npm run lint` exits 0
- [ ] `cd frontend && npm run test` exits 0
- [ ] Image in Post 68 can be clicked, shows resize handles
- [ ] Image can be resized via drag and via numeric dialog
- [ ] Image can be aligned left/center/right
- [ ] Image can be cropped (produces new uploaded image)
- [ ] Image alt text can be edited via dialog
- [ ] Cropped/resized/aligned image HTML survives `sanitizeHtml()`

### Must Have
- Drag resize handles on image click
- Numeric resize dialog with width/height inputs (aspect ratio locked by default)
- Alignment buttons (left/center/right) in toolbar when image is selected
- Client-side crop using `react-easy-crop` with canvas rendering and upload via `onImageUpload`
- Alt text editing dialog
- `sanitize-html.ts` updated if needed (validation shows it's NOT needed — `style` attr already allowed)
- Legacy images (without attributes) display correctly and become editable on click
- Min width 50px, max width editor container width
- Aspect ratio locked by default in numeric resize dialog

### Must NOT Have (Guardrails)
- NO backend changes
- NO `post-editor.tsx` or `page-editor.tsx` changes (unless `onImageUpload` needs adjustment — unlikely)
- NO lazy loading, lightbox, responsive `<picture>` elements, or image optimization
- NO figure/caption system
- NO image drag-to-reorder within text
- NO image filters or effects
- NO image deletion from server on crop/replace
- NO batch image editing
- AI slop: no excessive comments, no over-abstraction, no generic names

---

## Verification Strategy

> **ZERO HUMAN INTERVENTION** - ALL verification is agent-executed. No exceptions.

### Test Decision
- **Infrastructure exists**: YES (Vitest + Testing Library)
- **Automated tests**: Tests-after (add tests for new components after implementation)
- **Framework**: Vitest

### QA Policy
Every task MUST include agent-executed QA scenarios.
Evidence saved to `.sisyphus/evidence/task-{N}-{scenario-slug}.{ext}`.

- **Frontend/UI**: Use Playwright — navigate, interact, assert DOM, screenshot
- **Build/Lint**: Use Bash — run commands, check exit codes
- **HTML Output**: Use Bash — inspect editor HTML output via Playwright evaluate

---

## Execution Strategy

### Parallel Execution Waves

```
Wave 1 (Start Immediately - foundation):
├── Task 1: Install dependencies [quick]
├── Task 2: Swap Image → ImageResize extension + validate [deep]
└── Task 3: Add alignment toolbar buttons [quick]

Wave 2 (After Wave 1 - dialogs):
├── Task 4: Create image-resize-dialog component [quick]
├── Task 5: Create image-alt-dialog component [quick]
├── Task 6: Create image-crop-dialog component [unspecified-high]
└── Task 7: Wire all dialogs into rich-text-editor + final integration [unspecified-high]

Wave FINAL (After ALL tasks — 4 parallel reviews):
├── Task F1: Plan compliance audit (oracle)
├── Task F2: Code quality review (unspecified-high)
├── Task F3: Real manual QA (unspecified-high)
└── Task F4: Scope fidelity check (deep)
-> Present results -> Get explicit user okay
```

### Dependency Matrix

| Task | Depends On | Blocks |
|------|-----------|--------|
| 1    | -         | 2, 3, 4, 5, 6, 7 |
| 2    | 1         | 3, 4, 5, 6, 7 |
| 3    | 2         | 7 |
| 4    | 2         | 7 |
| 5    | 2         | 7 |
| 6    | 2         | 7 |
| 7    | 3, 4, 5, 6 | F1-F4 |

### Agent Dispatch Summary

- **Wave 1**: 3 tasks — T1 → `quick`, T2 → `deep`, T3 → `quick` (T2+T3 after T1)
- **Wave 2**: 4 tasks — T4 → `quick`, T5 → `quick`, T6 → `unspecified-high`, T7 → `unspecified-high`
- **FINAL**: 4 tasks — F1 → `oracle`, F2 → `unspecified-high`, F3 → `unspecified-high`, F4 → `deep`

---

## TODOs

- [ ] 1. Install dependencies

  **What to do**:
  - Run `cd frontend && npm install tiptap-extension-resize-image react-easy-crop`
  - Verify `package.json` contains both new dependencies
  - Run `npm run build` to confirm no type/compilation errors from new packages

  **Must NOT do**:
  - Do not install any TipTap Pro packages
  - Do not modify any source files in this task

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Single npm install command + build verification
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: NO (foundation task)
  - **Parallel Group**: Wave 1 (first task, blocks all others)
  - **Blocks**: 2, 3, 4, 5, 6, 7
  - **Blocked By**: None

  **References**:
  - `frontend/package.json` — Add `tiptap-extension-resize-image` and `react-easy-crop` to dependencies
  - GitHub `bae-sh/tiptap-extension-resize-image` — npm package name is `tiptap-extension-resize-image`, compatible with TipTap v2
  - npm `react-easy-crop` — v5.5.7, peer dep is React >=17

  **Acceptance Criteria**:
  - [ ] `tiptap-extension-resize-image` appears in `frontend/package.json` dependencies
  - [ ] `react-easy-crop` appears in `frontend/package.json` dependencies
  - [ ] `cd frontend && npm run build` exits 0

  **QA Scenarios**:
  ```
  Scenario: Dependencies installed correctly
    Tool: Bash
    Preconditions: frontend directory exists
    Steps:
      1. Run `cd frontend && grep "tiptap-extension-resize-image" package.json`
      2. Run `cd frontend && grep "react-easy-crop" package.json`
      3. Run `cd frontend && npm run build`
    Expected Result: Both grep commands output matching lines. Build exits 0.
    Failure Indicators: grep returns no match; build fails with module not found
    Evidence: .sisyphus/evidence/task-1-install-deps.txt

  Scenario: Build fails after install
    Tool: Bash
    Preconditions: New packages installed
    Steps:
      1. Run `cd frontend && npm run build 2>&1`
    Expected Result: Exit code 0, no TypeScript or module resolution errors
    Failure Indicators: "Cannot find module" or TypeScript errors referencing new packages
    Evidence: .sisyphus/evidence/task-1-build-check.txt
  ```

  **Commit**: YES (groups with Task 2)
  - Message: `feat(editor): add image resize and alignment dependencies`
  - Files: `frontend/package.json`, `frontend/package-lock.json`

---

- [ ] 2. Swap Image → ImageResize extension + validate

  **What to do**:
  - In `frontend/src/components/cms/rich-text-editor.tsx`:
    - Replace `import Image from "@tiptap/extension-image"` with `import { ImageResize } from "tiptap-extension-resize-image"`
    - Replace the `Image.configure(...)` block (lines 135-139) with `ImageResize.configure({ minWidth: 50, maxWidth: 800 })` — remove the `HTMLAttributes.class` since the extension handles styling via its own CSS; keep `allowBase64: true` if present
    - The extension provides drag handles automatically — no additional code needed for resize handles
    - Update the `setImage` call at line 202 to work with `ImageResize` (same API — `setImage({ src, alt })` is inherited)
  - Verify the editor still renders and existing images still display
  - Run `npm run build` and `npm run lint`

  **Must NOT do**:
  - Do not remove the existing image upload dialog or flow
  - Do not change `post-editor.tsx` or `page-editor.tsx`
  - Do not modify `sanitize-html.ts`
  - Do not add alignment buttons yet (Task 3)

  **Recommended Agent Profile**:
  - **Category**: `deep`
    - Reason: Core extension swap requires understanding the extension API and validating compatibility
  - **Skills**: [`react-best-practices`]
    - `react-best-practices`: Validating TipTap/React integration patterns

  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Wave 1 (after Task 1)
  - **Blocks**: 3, 4, 5, 6, 7
  - **Blocked By**: 1

  **References**:
  - `frontend/src/components/cms/rich-text-editor.tsx:1-161` — Full editor setup. Key lines:
    - Line 4: `import Image from "@tiptap/extension-image"` — REPLACE
    - Lines 135-139: `Image.configure({ HTMLAttributes: { class: "max-w-full h-auto rounded-md" } })` — REPLACE with `ImageResize.configure`
    - Line 202: `editor.chain().focus().setImage({ src: url, alt: imageAlt || undefined }).run()` — same API, no change needed
  - GitHub `bae-sh/tiptap-extension-resize-image` source:
    - `image-resize.ts` — exports `ImageResize` which extends `@tiptap/extension-image`
    - Uses same `setImage` command
    - Config options: `inline`, `minWidth`, `maxWidth`, `allowBase64`, `HTMLAttributes`
    - Adds `containerStyle` and `wrapperStyle` as node attributes (CSS style strings)
  - `frontend/src/lib/sanitize-html.ts` — Line-by-line: allows `img` tag with `width`, `height`, `style`, `src`, `alt`, `class` attributes. No changes needed.

  **Acceptance Criteria**:
  - [ ] `import Image from "@tiptap/extension-image"` is removed
  - [ ] `import { ImageResize } from "tiptap-extension-resize-image"` is present
  - [ ] `Image.configure(...)` is replaced with `ImageResize.configure({ minWidth: 50, maxWidth: 800 })`
  - [ ] `cd frontend && npm run build` exits 0
  - [ ] `cd frontend && npm run lint` exits 0
  - [ ] Existing image upload flow still works (no changes to `handleImageUpload` callback)

  **QA Scenarios**:
  ```
  Scenario: Extension swap compiles and builds
    Tool: Bash
    Preconditions: Task 1 completed (packages installed)
    Steps:
      1. Run `cd frontend && npm run build 2>&1`
      2. Run `cd frontend && npm run lint 2>&1`
    Expected Result: Both commands exit 0 with no errors
    Failure Indicators: "Cannot find module 'tiptap-extension-resize-image'" or TypeScript type errors
    Evidence: .sisyphus/evidence/task-2-build-lint.txt

  Scenario: Old Image import is gone
    Tool: Bash
    Preconditions: Code changes applied
    Steps:
      1. Run `grep "@tiptap/extension-image" frontend/src/components/cms/rich-text-editor.tsx`
      2. Run `grep "tiptap-extension-resize-image" frontend/src/components/cms/rich-text-editor.tsx`
    Expected Result: First grep returns nothing. Second grep returns the import line.
    Failure Indicators: Old import still present or new import missing
    Evidence: .sisyphus/evidence/task-2-import-check.txt
  ```

  **Commit**: YES (groups with Task 1)
  - Message: `feat(editor): swap Image extension for ImageResize with drag handles`
  - Files: `frontend/src/components/cms/rich-text-editor.tsx`
  - Pre-commit: `cd frontend && npm run build`

---

- [ ] 3. Add image alignment toolbar buttons

  **What to do**:
  - In `frontend/src/components/cms/rich-text-editor.tsx`, add image alignment buttons that appear when an image is selected:
    - Add 3 toolbar buttons after the existing image upload button: Align Image Left, Align Image Center, Align Image Right
    - Use `editor.isActive("image")` to show/hide these buttons (only visible when image is selected)
    - The `ImageResize` extension supports alignment via `setImage` with `containerStyle` or `wrapperStyle`:
      - Left: `containerStyle: "float: left"`, `wrapperStyle: "display: inline-flex; float: left"`
      - Center: `containerStyle: "margin: 0 auto"`, `wrapperStyle: "display: flex; justify-content: center"`
      - Right: `containerStyle: "float: right"`, `wrapperStyle: "display: inline-flex; float: right"`
    - Alternatively, check the extension's built-in alignment commands by reading the source
    - Use lucide-react icons: `AlignLeft`, `AlignCenter`, `AlignRight` (already imported for text alignment)
    - Add a separator before the image alignment group
  - Run `npm run build` and `npm run lint`

  **Must NOT do**:
  - Do not create a separate component file for these buttons — keep inline in toolbar
  - Do not modify text alignment (existing `setTextAlign` commands) — these are for paragraphs/headings only
  - Do not change the image upload dialog

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Small UI addition — a few toolbar buttons with known API calls
  - **Skills**: [`react-best-practices`]

  **Parallelization**:
  - **Can Run In Parallel**: NO (depends on Task 2 for extension API)
  - **Parallel Group**: Wave 1 (after Task 2)
  - **Blocks**: 7
  - **Blocked By**: 2

  **References**:
  - `frontend/src/components/cms/rich-text-editor.tsx:370-378` — Current image upload button location. Insert alignment buttons after this.
  - `frontend/src/components/cms/rich-text-editor.tsx:16-38` — lucide-react imports. `AlignLeft`, `AlignCenter`, `AlignRight` already imported.
  - `frontend/src/components/cms/rich-text-editor.tsx:301-322` — Existing text alignment buttons pattern. Follow the same `ToolbarButton` pattern for image alignment.
  - GitHub `bae-sh/tiptap-extension-resize-image` — Check `image-resize.ts` for alignment API. The extension may have built-in alignment via `updateAttributes` on the image node.

  **Acceptance Criteria**:
  - [ ] 3 image alignment buttons appear in toolbar when `editor.isActive("image")` is true
  - [ ] Buttons are hidden when no image is selected
  - [ ] Clicking left/center/right aligns the selected image
  - [ ] `cd frontend && npm run build` exits 0
  - [ ] `cd frontend && npm run lint` exits 0

  **QA Scenarios**:
  ```
  Scenario: Image alignment buttons conditionally render
    Tool: Playwright
    Preconditions: Dev server running, editor loaded with content containing an image (Post 68)
    Steps:
      1. Navigate to post editor for Post 68
      2. Click on the image in the editor
      3. Assert 3 alignment buttons are visible in toolbar
      4. Click elsewhere (not on image)
      5. Assert alignment buttons are hidden
    Expected Result: Buttons appear on image select, disappear on deselect
    Failure Indicators: Buttons always visible or never visible
    Evidence: .sisyphus/evidence/task-3-alignment-buttons.png

  Scenario: Build passes
    Tool: Bash
    Steps:
      1. Run `cd frontend && npm run build 2>&1`
    Expected Result: Exit code 0
    Evidence: .sisyphus/evidence/task-3-build.txt
  ```

  **Commit**: YES (groups with Tasks 4-5)
  - Message: `feat(editor): add image alignment toolbar buttons`
  - Files: `frontend/src/components/cms/rich-text-editor.tsx`
  - Pre-commit: `cd frontend && npm run build`

---

- [ ] 4. Create image-resize-dialog component

  **What to do**:
  - Create `frontend/src/components/cms/image-resize-dialog.tsx`
  - A dialog that opens when user double-clicks or uses a toolbar button on a selected image
  - Props: `open`, `onOpenChange`, `currentWidth`, `currentHeight`, `onResize(width: number, height: number)`, `aspectRatio: number`
  - UI:
    - Width input (number)
    - Height input (number)
    - Lock aspect ratio toggle (default: locked). When locked, changing width auto-calculates height and vice versa
    - Display current aspect ratio
    - Cancel and Apply buttons
  - Use existing shadcn/ui Dialog, Input, Label, Button components (same pattern as link dialog in rich-text-editor.tsx)
  - Use `lucide-react` `Lock` / `Unlock` icon for aspect ratio toggle
  - Min width: 50, Max width: 800 (matching extension config)
  - Validate inputs: numbers only, within min/max range, show error on invalid

  **Must NOT do**:
  - Do not wire this into the editor yet (Task 7 does that)
  - Do not add image preview inside the dialog
  - Do not use any external form library — keep it simple with useState

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Standalone dialog component with well-defined props
  - **Skills**: [`react-best-practices`]

  **Parallelization**:
  - **Can Run In Parallel**: YES (with Tasks 5, 6)
  - **Parallel Group**: Wave 2
  - **Blocks**: 7
  - **Blocked By**: 2

  **References**:
  - `frontend/src/components/cms/rich-text-editor.tsx:458-488` — Link dialog pattern. Follow the same Dialog/Input/Button structure.
  - `frontend/src/components/cms/rich-text-editor.tsx:490-529` — Image upload dialog pattern. Same shadcn/ui Dialog structure.
  - `frontend/src/components/ui/dialog.tsx` — shadcn/ui Dialog component
  - `frontend/src/components/ui/input.tsx` — shadcn/ui Input component
  - `frontend/src/components/ui/label.tsx` — shadcn/ui Label component
  - `frontend/src/components/ui/button.tsx` — shadcn/ui Button component

  **Acceptance Criteria**:
  - [ ] File created: `frontend/src/components/cms/image-resize-dialog.tsx`
  - [ ] Component accepts `open`, `onOpenChange`, `currentWidth`, `currentHeight`, `onResize`, `aspectRatio` props
  - [ ] Width and height inputs are number-only, clamped to 50-800 range
  - [ ] Aspect ratio lock toggle works: changing width updates height proportionally and vice versa
  - [ ] `cd frontend && npm run build` exits 0

  **QA Scenarios**:
  ```
  Scenario: Component builds without errors
    Tool: Bash
    Steps:
      1. Run `cd frontend && npm run build 2>&1`
    Expected Result: Exit code 0, no TypeScript errors
    Failure Indicators: Type errors in new file
    Evidence: .sisyphus/evidence/task-4-build.txt

  Scenario: Aspect ratio lock calculates correctly
    Tool: Bash (Vitest)
    Steps:
      1. Write a unit test that renders the component with aspectRatio=16/9, currentWidth=800, currentHeight=450
      2. Change width to 400 — assert height becomes 225
      3. Toggle lock off, change width to 400 — assert height stays 450
    Expected Result: Locked mode recalculates; unlocked mode preserves height
    Evidence: .sisyphus/evidence/task-4-aspect-test.txt
  ```

  **Commit**: YES (groups with Tasks 3, 5)
  - Message: `feat(editor): add image resize dialog component`
  - Files: `frontend/src/components/cms/image-resize-dialog.tsx`

---

- [ ] 5. Create image-alt-dialog component

  **What to do**:
  - Create `frontend/src/components/cms/image-alt-dialog.tsx`
  - A simple dialog for editing alt text of the selected image
  - Props: `open`, `onOpenChange`, `currentAlt`, `onSave(alt: string)`
  - UI:
    - Text input showing current alt text
    - Hint text explaining alt text purpose
    - Cancel and Save buttons
  - Use existing shadcn/ui Dialog, Input, Label, Button components
  - Allow empty alt text (for decorative images)

  **Must NOT do**:
  - Do not wire into editor yet (Task 7)
  - Do not add image preview

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Very simple dialog — single input field
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES (with Tasks 4, 6)
  - **Parallel Group**: Wave 2
  - **Blocks**: 7
  - **Blocked By**: 2

  **References**:
  - `frontend/src/components/cms/rich-text-editor.tsx:458-488` — Link dialog pattern. Nearly identical structure.
  - `frontend/src/components/ui/dialog.tsx` — shadcn/ui Dialog component

  **Acceptance Criteria**:
  - [ ] File created: `frontend/src/components/cms/image-alt-dialog.tsx`
  - [ ] Component accepts `open`, `onOpenChange`, `currentAlt`, `onSave` props
  - [ ] Empty alt text is allowed
  - [ ] `cd frontend && npm run build` exits 0

  **QA Scenarios**:
  ```
  Scenario: Component builds without errors
    Tool: Bash
    Steps:
      1. Run `cd frontend && npm run build 2>&1`
    Expected Result: Exit code 0
    Evidence: .sisyphus/evidence/task-5-build.txt
  ```

  **Commit**: YES (groups with Tasks 3, 4)
  - Message: `feat(editor): add image alt text dialog component`
  - Files: `frontend/src/components/cms/image-alt-dialog.tsx`

---

- [ ] 6. Create image-crop-dialog component

  **What to do**:
  - Create `frontend/src/components/cms/image-crop-dialog.tsx`
  - A dialog using `react-easy-crop` for client-side image cropping
  - Props: `open`, `onOpenChange`, `imageSrc: string`, `onCropComplete: (file: File) => void`
  - Flow:
    1. Load image from `imageSrc` URL into `react-easy-crop`'s `Cropper` component
    2. User adjusts crop area (zoom, rotate, position)
    3. On confirm: use canvas to extract cropped region as a new image blob
    4. Convert blob to `File` object and call `onCropComplete(file)`
  - UI:
    - Crop area (square/rectangle with adjustable aspect ratio)
    - Zoom slider
    - Aspect ratio selector: Free, 1:1, 4:3, 16:9
    - Cancel and Crop buttons
  - Implementation details:
    - Use `react-easy-crop`'s `Cropper` component with `onCropChange`, `onZoomChange`, `onCropComplete` callbacks
    - The `onCropComplete` callback provides `croppedAreaPixels` ({ x, y, width, height })
    - Create a canvas element, draw the image cropped to those pixels, then `canvas.toBlob()`
    - Convert blob to File: `new File([blob], "cropped-image.png", { type: "image/png" })`
  - Use shadcn/ui Dialog for the wrapper

  **Must NOT do**:
  - Do not upload the cropped image in this component — just pass the File to parent
  - Do not use any server-side processing
  - Do not add image filters or rotation beyond what react-easy-crop provides

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: Most complex new component — requires canvas API knowledge and react-easy-crop integration
  - **Skills**: [`react-best-practices`]

  **Parallelization**:
  - **Can Run In Parallel**: YES (with Tasks 4, 5)
  - **Parallel Group**: Wave 2
  - **Blocks**: 7
  - **Blocked By**: 2

  **References**:
  - `react-easy-crop` docs: `Cropper` component accepts `image`, `crop`, `zoom`, `aspect`, `onCropChange`, `onZoomChange`, `onCropComplete`. The `onCropComplete` provides `croppedAreaPixels` with `{ x, y, width, height }`.
  - Canvas crop pattern:
    ```typescript
    const canvas = document.createElement("canvas");
    canvas.width = croppedAreaPixels.width;
    canvas.height = croppedAreaPixels.height;
    const ctx = canvas.getContext("2d");
    const img = new Image();
    img.src = imageSrc;
    img.onload = () => {
      ctx.drawImage(img, croppedAreaPixels.x, croppedAreaPixels.y, croppedAreaPixels.width, croppedAreaPixels.height, 0, 0, croppedAreaPixels.width, croppedAreaPixels.height);
      canvas.toBlob((blob) => { /* convert to File */ }, "image/png");
    };
    ```
  - `frontend/src/components/cms/rich-text-editor.tsx:98` — `onImageUpload?: (file: File) => Promise<string>` — This is what the parent will call with the cropped File

  **Acceptance Criteria**:
  - [ ] File created: `frontend/src/components/cms/image-crop-dialog.tsx`
  - [ ] Component renders `react-easy-crop` Cropper with zoom slider
  - [ ] Aspect ratio selector works (Free, 1:1, 4:3, 16:9)
  - [ ] Crop button produces a File object via canvas rendering
  - [ ] `cd frontend && npm run build` exits 0

  **QA Scenarios**:
  ```
  Scenario: Component builds without errors
    Tool: Bash
    Steps:
      1. Run `cd frontend && npm run build 2>&1`
    Expected Result: Exit code 0
    Evidence: .sisyphus/evidence/task-6-build.txt

  Scenario: Crop produces valid File object
    Tool: Bash (Vitest)
    Steps:
      1. Test the canvas crop utility function with mock croppedAreaPixels
      2. Assert the output is a File with type "image/png" and size > 0
    Expected Result: Valid File object returned
    Evidence: .sisyphus/evidence/task-6-crop-test.txt
  ```

  **Commit**: YES (groups with Task 7)
  - Message: `feat(editor): add image crop dialog with react-easy-crop`
  - Files: `frontend/src/components/cms/image-crop-dialog.tsx`

---

- [ ] 7. Wire all dialogs into rich-text-editor + final integration

  **What to do**:
  - In `frontend/src/components/cms/rich-text-editor.tsx`:
    1. Import the 3 new dialog components
    2. Add state for each dialog: `resizeDialogOpen`, `altDialogOpen`, `cropDialogOpen`
    3. Add state for selected image data: `selectedImageSrc`, `selectedImageAlt`, `selectedImageWidth`, `selectedImageHeight`
    4. Add a toolbar button or double-click handler that opens the appropriate dialog when an image is selected:
       - Add a "Resize" button that opens `image-resize-dialog`
       - Add an "Alt Text" button that opens `image-alt-dialog`
       - Add a "Crop" button that opens `image-crop-dialog`
       - These should only be visible when `editor.isActive("image")` is true
    5. Wire dialog callbacks:
       - `onResize(width, height)`: Call `editor.chain().focus().setImage({ src, alt, width, height }).run()` or update the image node attributes
       - `onSave(alt)`: Call `editor.chain().focus().setImage({ src, alt }).run()` on the currently selected image
       - `onCropComplete(file)`: Upload via `onImageUpload(file)`, then replace the image src with the new URL
    6. Handle the `onCropComplete` upload flow:
       ```typescript
       const handleCropComplete = async (file: File) => {
         if (!onImageUpload) return;
         const newSrc = await onImageUpload(file);
         editor.chain().focus().setImage({ src: newSrc, alt: selectedImageAlt }).run();
         setCropDialogOpen(false);
       };
       ```
    7. Populate selected image state when image is clicked (use editor's `onSelectionUpdate` or read attributes from the selected node)
  - Verify all features work together: resize handles, alignment, crop, alt text, numeric resize
  - Run `npm run build`, `npm run lint`, `npm run test`

  **Must NOT do**:
  - Do not modify any backend files
  - Do not change the existing image upload dialog (for inserting NEW images)
  - Do not change `post-editor.tsx` or `page-editor.tsx`
  - Do not add lightbox, lazy loading, or image optimization

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: Integration task tying all components together — needs careful state management
  - **Skills**: [`react-best-practices`, `react-useeffect`]

  **Parallelization**:
  - **Can Run In Parallel**: NO (final integration)
  - **Parallel Group**: Sequential (after all Wave 2 tasks)
  - **Blocks**: F1-F4
  - **Blocked By**: 3, 4, 5, 6

  **References**:
  - `frontend/src/components/cms/rich-text-editor.tsx` — Full file. Key integration points:
    - Lines 118-161: Editor setup with extensions — `ImageResize` already added in Task 2
    - Lines 196-211: `handleImageUpload` — pattern for uploading and inserting image. Follow this pattern for crop upload.
    - Lines 232-432: Toolbar section. Add image editing buttons after line 378 (existing image upload button).
    - Lines 457-529: Existing dialogs (link, image upload). Add 3 new dialogs after these.
  - `frontend/src/components/cms/image-resize-dialog.tsx` — Created in Task 4
  - `frontend/src/components/cms/image-alt-dialog.tsx` — Created in Task 5
  - `frontend/src/components/cms/image-crop-dialog.tsx` — Created in Task 6
  - `frontend/src/components/cms/rich-text-editor.tsx:98` — `onImageUpload` callback signature

  **Acceptance Criteria**:
  - [ ] All 3 dialogs are imported and rendered in rich-text-editor.tsx
  - [ ] Toolbar shows Resize, Alt Text, Crop buttons when image is selected
  - [ ] Resize dialog updates image width/height
  - [ ] Alt text dialog updates image alt attribute
  - [ ] Crop dialog uploads new image and replaces src
  - [ ] Alignment buttons from Task 3 still work
  - [ ] Drag resize handles from extension still work
  - [ ] `cd frontend && npm run build` exits 0
  - [ ] `cd frontend && npm run lint` exits 0
  - [ ] `cd frontend && npm run test` exits 0

  **QA Scenarios**:
  ```
  Scenario: Full image editing workflow
    Tool: Playwright
    Preconditions: Dev server running, Post 68 editor loaded (has an image)
    Steps:
      1. Click on the image in the editor
      2. Assert resize handles are visible (drag handle elements)
      3. Assert toolbar shows image editing buttons (Resize, Alt, Crop, Align)
      4. Click "Resize" button → dialog opens with current dimensions
      5. Change width to 400 → click Apply → image resizes
      6. Take screenshot
      7. Click "Alt Text" button → dialog opens with current alt
      8. Type new alt text → click Save
      9. Click "Align Center" button → image centers
      10. Take screenshot
    Expected Result: Each action produces the expected visual change
    Failure Indicators: Dialogs don't open, image doesn't resize/align
    Evidence: .sisyphus/evidence/task-7-full-workflow.png

  Scenario: Build, lint, and test pass
    Tool: Bash
    Steps:
      1. Run `cd frontend && npm run build 2>&1`
      2. Run `cd frontend && npm run lint 2>&1`
      3. Run `cd frontend && npm run test 2>&1`
    Expected Result: All three commands exit 0
    Evidence: .sisyphus/evidence/task-7-build-lint-test.txt

  Scenario: Editor HTML output preserves image attributes
    Tool: Playwright
    Preconditions: Image has been resized, aligned, and alt text updated
    Steps:
      1. Use page.evaluate to get `editor.getHTML()`
      2. Parse the HTML string
      3. Assert image element has `style` attribute containing width/alignment
      4. Assert image element has `alt` attribute with updated text
    Expected Result: HTML contains style and alt attributes
    Failure Indicators: Attributes stripped or missing
    Evidence: .sisyphus/evidence/task-7-html-output.txt
  ```

  **Commit**: YES (groups with Task 6)
  - Message: `feat(editor): wire image editing dialogs into rich text editor`
  - Files: `frontend/src/components/cms/rich-text-editor.tsx`
  - Pre-commit: `cd frontend && npm run build`

## Final Verification Wave (MANDATORY — after ALL implementation tasks)

> 4 review agents run in PARALLEL. ALL must APPROVE.

- [ ] F1. **Plan Compliance Audit** — `oracle`
  Read the plan end-to-end. For each "Must Have": verify implementation exists (read file, check component). For each "Must NOT Have": search codebase for forbidden patterns. Check evidence files exist in .sisyphus/evidence/.
  Output: `Must Have [N/N] | Must NOT Have [N/N] | Tasks [N/N] | VERDICT: APPROVE/REJECT`

- [ ] F2. **Code Quality Review** — `unspecified-high`
  Run `cd frontend && npm run build && npm run lint && npm run test`. Review all changed files for: `any` types, empty catches, console.log in prod, unused imports. Check AI slop: excessive comments, over-abstraction.
  Output: `Build [PASS/FAIL] | Lint [PASS/FAIL] | Tests [N pass/N fail] | VERDICT`

- [ ] F3. **Real Manual QA** — `unspecified-high` (+ `playwright` skill if UI)
  Start dev server. Navigate to Post 68 editor. Test: click image shows resize handles, drag resize works, alignment buttons work, crop dialog opens and produces new image, alt text dialog works. Capture screenshots.
  Output: `Scenarios [N/N pass] | VERDICT`

- [ ] F4. **Scope Fidelity Check** — `deep`
  For each task: read "What to do", read actual diff. Verify 1:1 — everything in spec was built, nothing beyond spec was built. Detect cross-task contamination.
  Output: `Tasks [N/N compliant] | VERDICT`

---

## Commit Strategy

- **Task 1-2**: `feat(editor): add image resize and alignment to rich text editor` — package.json, rich-text-editor.tsx
- **Task 3-5**: `feat(editor): add image alignment buttons and resize/alt dialogs` — rich-text-editor.tsx, image-resize-dialog.tsx, image-alt-dialog.tsx
- **Task 6-7**: `feat(editor): add image crop and wire all image editing dialogs` — image-crop-dialog.tsx, rich-text-editor.tsx

---

## Success Criteria

### Verification Commands
```bash
cd frontend && npm run build   # Expected: exit 0, no errors
cd frontend && npm run lint    # Expected: exit 0
cd frontend && npm run test    # Expected: all tests pass
```

### Final Checklist
- [ ] All "Must Have" present
- [ ] All "Must NOT Have" absent
- [ ] All tests pass
- [ ] Build succeeds with no errors
