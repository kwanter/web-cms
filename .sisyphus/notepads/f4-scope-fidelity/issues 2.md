# F4 Scope Fidelity — Issues

## Task 3 Non-Compliance: Alignment Toolbar Buttons Missing

**Severity**: Major — explicit "What to do" not implemented

**Spec requirement** (Task 3, lines 302–373):
- Add 3 toolbar buttons: Align Image Left, Align Image Center, Align Image Right
- Use `editor.isActive("image")` to conditionally show
- Use `AlignLeft`, `AlignCenter`, `AlignRight` lucide-react icons (already imported)
- Implementation via `setImage` with `containerStyle`/`wrapperStyle` attributes:
  - Left: `containerStyle: "float: left"`, `wrapperStyle: "display: inline-flex; float: left"`
  - Center: `containerStyle: "margin: 0 auto"`, `wrapperStyle: "display: flex; justify-content: center"`
  - Right: `containerStyle: "float: right"`, `wrapperStyle: "display: inline-flex; float: right"`

**Actual**:
- Zero alignment buttons in toolbar
- Diff grep for `AlignLeft`, `AlignCenter`, `AlignRight`, `containerStyle`, `wrapperStyle` returned nothing
- `tiptap-extension-resize-image` provides built-in alignment via its `PositionController` drag handle overlay — alignment IS functionally available, but NOT via the specced toolbar buttons

**Evidence**: `rtk git diff 10ada05^..10ada05 -- frontend/src/components/cms/rich-text-editor.tsx | grep -E '(AlignLeft|AlignCenter|AlignRight|containerStyle|wrapperStyle)'` → no output

---

## Scope Expansion: Resize/Alt/Crop Toolbar Buttons in Task 7

**Severity**: Minor — beyond spec's explicit "What to do" for Task 7 wiring

**Spec requirement** (Task 7, lines 591–705):
- "Add a 'Resize' button that opens `image-resize-dialog`"
- "Add an 'Alt Text' button that opens `image-alt-dialog`"
- "Add a 'Crop' button that opens `image-crop-dialog`"

The spec mentions these as toolbar buttons, but only Resize is explicitly named in the toolbar-addition language. Alt Text and Crop as toolbar buttons are implied by the wiring but not explicitly called out as "add N toolbar buttons" the way Task 3 specified alignment buttons.

**Actual**: 3 buttons added (Resize, Alt Text, Crop) — all visible under `editor.isActive("image")`

**Risk**: Low — buttons are useful and aligned with the overall goal, but not all explicitly specced

---

## Commit Structure Deviation

**Severity**: Informational

**Plan**: 3 separate commits
- Commit 1: Tasks 1+2
- Commit 2: Tasks 3+4+5
- Commit 3: Tasks 6+7

**Actual**: Single all-in-one commit `10ada05` for all 7 tasks, followed by `e43516f` (bug fix: missing import) and `30e13cb` (lint fixes)

This does not affect scope purity but violates the planned commit discipline.

---

## Sisyphus Plan/EV Files in Implementation Commit

**Severity**: Informational / Process issue

The implementation commit `10ada05` includes:
- `.sisyphus/boulder.json` (Sisyphus tracking — should not be implementation-scoped)
- `.sisyphus/evidence/build-verification.md` (evidence file)
- `.sisyphus/plans/enhance-image-editing.md` (the plan itself)
- `.sisyphus/plans/shared-header-footer-paper-consistency-plan.md` (deleted)

Evidence and tracking files should be in their own commits, not mixed with implementation. The deleted plan file is also anomalous.

**Pure implementation files in 10ada05**: 6 files
- `frontend/package.json`
- `frontend/package-lock.json`
- `frontend/src/components/cms/image-alt-dialog.tsx`
- `frontend/src/components/cms/image-crop-dialog.tsx`
- `frontend/src/components/cms/image-resize-dialog.tsx`
- `frontend/src/components/cms/rich-text-editor.tsx`
- `frontend/src/types/tiptap-extension-resize-image.d.ts`
