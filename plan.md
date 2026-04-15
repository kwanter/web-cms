# Plan: Media Editor — Image Replace & Delete in Rich Text Editor
Date: 2026-04-15

## Root Cause
When an editor opens a saved post and clicks on an inline image, Tiptap creates a `TextSelection` (cursor position *after* the image node), not a `NodeSelection`. The toolbar's `isImage = editor.isActive("image")` only detects `NodeSelection`, so the image editing controls (resize, alt, crop) never appear — making it seem like saved images can't be edited. The save/load flow is correct; the detection is broken.

## Affected Files / Areas
- `frontend/src/components/cms/editor-toolbar.tsx` — fix `isImage` detection + add Replace + Delete buttons
- `frontend/src/components/cms/rich-text-editor.tsx` — fix image click-to-select + add Replace dialog
- `frontend/src/components/cms/image-replace-dialog.tsx` *(new)* — dialog for swapping image file

## Steps

- [ ] **1. Fix image node detection in toolbar (`editor-toolbar.tsx`)**
  - Replace `const isImage = editor.isActive("image")` with a predicate that checks if the current selection is inside or adjacent to an image node:
    ```ts
    const isImage = (() => {
      const { $from } = editor.state.selection;
      return $from.node().type.name === "image"
          || $from.parent.type.name === "image";
    })();
    ```
  - Add a `useEffect` + `editor.on("selectionUpdate")` to re-render toolbar when selection changes (not just on `transaction` — otherwise the toolbar won't update when user clicks around).

- [ ] **2. Fix click-to-select image in editor (`rich-text-editor.tsx`)**
  - Add `onImageEdit` prop from toolbar: `onImageEdit={(action) => { ... }}`
  - When the editor content area is clicked (via `onClick` on `EditorContent` or an overlay), detect if the click was on an image and select it using `editor.commands.setNodeSelection(from)` — this converts a `TextSelection` to a `NodeSelection`, making `isImage` = `true` in the toolbar.
  - The simplest approach: add a `handleEditorClick` that uses `editor.view.posAtCoords({ left, top })` to find the position under the cursor, then `editor.commands.setNodeSelection(pos)` if it's an image.

- [ ] **3. Create `image-replace-dialog.tsx`**
  - Props: `open`, `onOpenChange`, `currentAlt`, `onReplace(file, alt)` callback
  - UI: file picker + optional alt text field (mirrors `image-alt-dialog.tsx`)
  - Upload is handled by parent via `onReplace` — no API call here

- [ ] **4. Wire Replace + Delete into toolbar (`editor-toolbar.tsx`)**
  - Add `onImageReplace` + `onImageDelete` props
  - Replace button: `RefreshCw` icon from lucide-react
  - Delete button: `Trash2` (already imported)
  - Both placed alongside existing image controls (resize, alt, crop)

- [ ] **5. Wire Replace dialog + Delete handler into editor (`rich-text-editor.tsx`)**
  - Add `replaceDialogOpen` state + `handleImageReplace` handler
  - `handleImageReplace(file, alt)`: calls `onImageUpload(file)` → gets new URL → calls `getSelectedImageAttrs()` → preserves `width`/`height` → `editor.chain().focus().setImage({ src, alt, width, height }).run()`
  - Delete: `editor.chain().focus().deleteNode().run()`
  - Delete confirmation: brief `window.confirm("Hapus gambar ini?")` before executing

- [ ] **6. Run tests and verify**
  - `npm run build` (type check + bundle)
  - `npm run lint` (no new errors)
  - Manual test: open post with inline images → click image → toolbar shows resize/alt/crop/replace/delete → replace with new file → save → reopen → image is updated
  - Manual test: click image → delete → image removed from editor → save → reopen → image gone

## Decisions & Constraints
- **Image selection fix is the critical change** — without it, none of the image editing controls work when reopening a saved post.
- **Replace preserves dimensions**: width/height carried from existing node; user can refine via Resize dialog after.
- **Delete needs no new API**: Tiptap `deleteNode()` removes the image node from the document directly.
- **No backend changes**: save/load HTML flow is already correct.

## Out of Scope
- Media library browser (pick from previously uploaded images)
- Video replace in YouTube embeds
- Bulk image operations
- Fixing resize handles on the ImageResize extension (separate concern)

