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

---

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
