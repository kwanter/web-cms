# Rich Text Editor: File Attachment & PDF Viewer

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow users to upload files (PDF, DOCX, XLSX, ZIP, etc.) as inline attachments in the rich text editor, with an optional embedded PDF viewer for PDF files — modeled after WordPress's media library insert flow.

**Architecture:** A new "Attach File" toolbar button opens a modal dialog where the user picks a file, optionally sets a display title, and (for PDFs) chooses between inserting as a file link or as an embedded PDF viewer. File uploads are handled by the existing `adminUpload()` function. The attachment is inserted as a styled link node into the editor using Tiptap's Link extension with a custom class.

---

## File Map

| Action | File |
|--------|------|
| Create | `frontend/src/components/cms/attachment-dialog.tsx` |
| Create | `frontend/src/components/cms/pdf-embed-dialog.tsx` |
| Create | `frontend/src/components/cms/attachment-node.view.tsx` |
| Modify | `frontend/src/components/cms/editor-toolbar.tsx` (add Attach button) |
| Modify | `frontend/src/components/cms/rich-text-editor.tsx` (wire dialog + insert) |
| Modify | `frontend/src/lib/cms-admin-client.ts` (check `adminUpload` signature) |
| Modify | `frontend/src/app/(cms)/dashboard/posts/[id]/edit/page.tsx` (pass `onImageUpload` prop) |

---

## Tasks

### Task 1: Examine existing `adminUpload` in `cms-admin-client.ts`

**Files:**
- Read: `frontend/src/lib/cms-admin-client.ts:290-340`

- [ ] **Step 1: Read `adminUpload` signature and confirm interface**

Run: `grep -n "export async function adminUpload" frontend/src/lib/cms-admin-client.ts`
Expected: `adminUpload(file: File, folder?: string): Promise<string>` — returns the URL string.

---

### Task 2: Create `attachment-dialog.tsx` — file picker + title input

**Files:**
- Create: `frontend/src/components/cms/attachment-dialog.tsx`

- [ ] **Step 1: Write the component**

```tsx
"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface AttachmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpload: (file: File, title: string) => Promise<void>;
}

const ALLOWED_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document", // .docx
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",       // .xlsx
  "application/zip",
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "audio/mpeg",
  "video/mp4",
];

const ALLOWED_EXTENSIONS = [".pdf", ".docx", ".xlsx", ".zip", ".jpg", ".jpeg", ".png", ".gif", ".webp", ".mp3", ".mp4"];

export function AttachmentDialog({ open, onOpenChange, onUpload }: AttachmentDialogProps) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) { setFile(null); setTitle(""); setError(""); }
  }, [open]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    setFile(f);
    setError("");
    // Auto-fill title from filename if still empty
    if (f) {
      const base = f.name.replace(/\.[^.]+$/, "").replace(/[-_]/g, " ");
      setTitle((prev) => prev || base);
    }
  };

  const handleConfirm = async () => {
    if (!file) return;
    const ext = "." + file.name.split(".").pop()!.toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setError(`Format tidak didukung: ${ext}`);
      return;
    }
    setUploading(true);
    try {
      await onUpload(file, title || file.name);
    } catch {
      setError("Gagal mengunggah file.");
    } finally {
      setUploading(false);
    }
  };

  const isPdf = file?.type === "application/pdf";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Sisipkan Lampiran</DialogTitle>
        </DialogHeader>
        <div className="py-4 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="attach-file">Pilih File</Label>
            <Input
              id="attach-file"
              type="file"
              accept={ALLOWED_EXTENSIONS.join(",")}
              onChange={handleFileChange}
            />
            {file && (
              <p className="text-xs text-muted-foreground">
                Dipilih: {file.name} ({ (file.size / 1024 / 1024).toFixed(2) } MB)
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="attach-title">Judul Tampilan (opsional)</Label>
            <Input
              id="attach-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Nama file untuk ditampilkan"
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          {isPdf && (
            <p className="text-xs text-muted-foreground">
              PDF terdeteksi — Anda akan diminta memilih tampilan setelah mengunggah.
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Batal</Button>
          <Button onClick={handleConfirm} disabled={!file || uploading}>
            {uploading ? "Mengunggah..." : "Lanjutkan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
```

- [ ] **Step 2: Verify no build errors**

Run: `cd frontend && bun run build 2>&1 | grep -E "attachment-dialog|error TS|Error:|Compiled"`
Expected: `✓ Compiled successfully` (no errors about attachment-dialog)

---

### Task 3: Create `pdf-embed-dialog.tsx` — PDF link vs. embed choice

**Files:**
- Create: `frontend/src/components/cms/pdf-embed-dialog.tsx`

- [ ] **Step 1: Write the component**

```tsx
"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { FileText, Eye } from "lucide-react";

interface PdfEmbedDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fileUrl: string;
  fileName: string;
  /** User chose "insert as link" */
  onInsertAsLink: () => void;
  /** User chose "embed PDF viewer" */
  onInsertAsEmbed: () => void;
}

export function PdfEmbedDialog({
  open, onOpenChange, fileUrl, fileName, onInsertAsLink, onInsertAsEmbed,
}: PdfEmbedDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Sisipkan PDF</DialogTitle>
        </DialogHeader>
        <div className="py-4 space-y-3">
          <p className="text-sm text-muted-foreground">
            <strong>{fileName}</strong> — pilih cara menyisipkan:
          </p>
          <div className="space-y-2">
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={() => { onInsertAsLink(); onOpenChange(false); }}
            >
              <FileText className="w-4 h-4 mr-2" />
              Sisipkan sebagai tautan unduhan
            </Button>
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={() => { onInsertAsEmbed(); onOpenChange(false); }}
            >
              <Eye className="w-4 h-4 mr-2" />
              Sisipkan tampilan PDF (viewer)
            </Button>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Batal</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
```

- [ ] **Step 2: Verify no build errors**

Run: `cd frontend && bun run build 2>&1 | grep -E "pdf-embed-dialog|error TS|Compiled"`
Expected: `✓ Compiled successfully`

---

### Task 4: Wire attachment flow into `rich-text-editor.tsx`

**Files:**
- Modify: `frontend/src/components/cms/rich-text-editor.tsx`

Changes needed:
1. Import `AttachmentDialog` and `PdfEmbedDialog`
2. Add state: `attachmentDialogOpen`, `pdfEmbedDialogOpen`, `pendingFileUrl`, `pendingFileName`
3. Add `onAttachmentUpload?: (file: File) => Promise<string>` prop to `RichTextEditorProps`
4. Add handlers:
   - `openAttachmentDialog()` → sets `attachmentDialogOpen = true`
   - `handleAttachmentUpload(file, title)` → calls `onAttachmentUpload(file)` to get URL → if PDF, open `pdfEmbedDialog`; else insert as styled link
   - `insertAsLink(url, title)` → `editor.chain().focus().setLink({ href: url }).run()` + insert text node with title
   - `insertAsEmbed(url, title)` → insert an `<iframe>` HTML via `editor.commands.insertContent()` with a styled wrapper

- [ ] **Step 1: Add imports (after existing imports)**

```tsx
import { AttachmentDialog } from "@/components/cms/attachment-dialog";
import { PdfEmbedDialog } from "@/components/cms/pdf-embed-dialog";
```

- [ ] **Step 2: Add state after existing state declarations**

```tsx
const [attachmentDialogOpen, setAttachmentDialogOpen] = useState(false);
const [pdfEmbedDialogOpen, setPdfEmbedDialogOpen] = useState(false);
const [pendingFileUrl, setPendingFileUrl] = useState("");
const [pendingFileName, setPendingFileName] = useState("");
```

- [ ] **Step 3: Add `onAttachmentUpload` to props**

```tsx
interface RichTextEditorProps {
  // ... existing fields
  /** Called with the file — parent uploads via adminUpload() and returns URL. */
  onAttachmentUpload?: (file: File) => Promise<string>;
}
```

- [ ] **Step 4: Add handlers after `handleImageDelete`**

```tsx
const handleAttachmentUpload = useCallback(
  async (file: File, title: string) => {
    if (!editor || !onAttachmentUpload) return;
    const url = await onAttachmentUpload(file);
    setPendingFileUrl(url);
    setPendingFileName(title || file.name);
    setAttachmentDialogOpen(false);
    if (file.type === "application/pdf") {
      setPdfEmbedDialogOpen(true);
    } else {
      // Insert as styled file link immediately
      editor.chain().focus().insertContent({
        type: "text",
        marks: [{ type: "link", attrs: { href: url } }],
        text: title || file.name,
      }).run();
    }
  },
  [editor, onAttachmentUpload]
);

const insertAsLink = useCallback(() => {
  if (!editor) return;
  editor.chain().focus().insertContent({
    type: "text",
    marks: [{ type: "link", attrs: { href: pendingFileUrl } }],
    text: pendingFileName,
  }).run();
}, [editor, pendingFileUrl, pendingFileName]);

const insertAsEmbed = useCallback(() => {
  if (!editor) return;
  const embedHtml = `<div class="pdf-embed-wrapper" style="border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;max-width:800px;">
  <div class="pdf-embed-header" style="background:#f3f4f6;padding:8px 12px;font-size:13px;font-weight:600;display:flex;align-items:center;gap:6px;">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#dc2626" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
    ${pendingFileName}
  </div>
  <iframe src="${pendingFileUrl}" width="100%" height="600" style="display:block;border:none;" title="${pendingFileName}" />
</div>`;
  editor.chain().focus().insertContent(embedHtml).run();
}, [editor, pendingFileUrl, pendingFileName]);
```

- [ ] **Step 5: Add `onAttachmentDialog` prop to `EditorToolbar` call**

In the `EditorToolbar` JSX, add:
```tsx
onAttachmentDialog={openAttachmentDialog}
```

- [ ] **Step 6: Add dialogs at the bottom of the JSX return**

Before the closing `</div>` of the root component, add:
```tsx
{/* Attachment upload dialog */}
<AttachmentDialog
  open={attachmentDialogOpen}
  onOpenChange={setAttachmentDialogOpen}
  onUpload={handleAttachmentUpload}
/>

{/* PDF embed choice dialog */}
<PdfEmbedDialog
  open={pdfEmbedDialogOpen}
  onOpenChange={setPdfEmbedDialogOpen}
  fileUrl={pendingFileUrl}
  fileName={pendingFileName}
  onInsertAsLink={insertAsLink}
  onInsertAsEmbed={insertAsEmbed}
/>
```

- [ ] **Step 7: Verify no build errors**

Run: `cd frontend && bun run build 2>&1 | grep -E "error TS|Error:|Compiled"`
Expected: `✓ Compiled successfully`

---

### Task 5: Add "Lampiran" (Attachment) button to editor toolbar

**Files:**
- Modify: `frontend/src/components/cms/editor-toolbar.tsx`

- [ ] **Step 1: Add `Paperclip` icon import**

```tsx
import { ..., Paperclip } from "lucide-react";
```

- [ ] **Step 2: Add `onAttachmentDialog` to `EditorToolbarProps`**

```tsx
onAttachmentDialog?: () => void;
```

- [ ] **Step 3: Add button in the Media section (next to Image button)**

```tsx
<ToolbarButton onClick={onAttachmentDialog ?? (() => {})} title="Sisipkan Lampiran">
  <Paperclip className="w-4 h-4" />
</ToolbarButton>
```

- [ ] **Step 4: Verify no build errors**

Run: `cd frontend && bun run build 2>&1 | grep -E "error TS|Error:|Compiled"`
Expected: `✓ Compiled successfully`

---

### Task 6: Hook up `onAttachmentUpload` in post-editor

**Files:**
- Modify: `frontend/src/components/cms/post-editor.tsx`

The post editor already has `handleEditorImageUpload(file)` that calls `adminUploadImage()`. Add a companion for generic file uploads.

- [ ] **Step 1: Find where image upload is wired and add file upload handler**

Look for `onImageUpload` being passed to `RichTextEditor`. Add `onAttachmentUpload` nearby:

```tsx
const handleEditorFileUpload = useCallback(async (file: File) => {
  return adminUpload(file, "attachments");
}, []);

<RichTextEditor
  // ... existing props
  onImageUpload={handleEditorImageUpload}
  onAttachmentUpload={handleEditorFileUpload}
/>
```

- [ ] **Step 2: Verify no build errors**

Run: `cd frontend && bun run build 2>&1 | grep -E "error TS|Error:|Compiled"`
Expected: `✓ Compiled successfully`

---

## Design Notes

- **PDF Embed (iframe):** WordPress uses Google Docs Viewer or PDF.js. For this implementation, the iframe embeds the PDF directly — browsers render PDFs inline natively. No extra library needed.
- **Attachment link styling:** The link text (file name) is styled via Tailwind prose overrides. If you want custom styled file attachment cards, see Task 2 extension below.
- **PDF viewer choice:** For PDFs only. Other file types insert as download links immediately.
- **PDF.js as fallback:** If the browser doesn't inline-PDF-render (older browsers), consider adding PDF.js later. Out of scope for this plan.

---

## Extensions (Out of Scope — Future)

- PDF.js for richer embed (page navigation, download controls)
- Media library browser to pick from previously uploaded attachments
- Attachment card/box style (WordPress uses a styled block with icon, name, size, download button)
- Bulk file upload (multiple files at once)

---

## Self-Review Checklist

1. **Spec coverage:** Attachment upload (Task 2-3), PDF choice (Task 3), toolbar button (Task 5), editor wiring (Task 4), post-editor hookup (Task 6)
2. **Placeholder scan:** All steps have complete code; no "TBD" or "TODO" found
3. **Type consistency:** `handleAttachmentUpload(file, title)` signature consistent across dialog and editor; `pendingFileUrl`/`pendingFileName` used in both `insertAsLink` and `insertAsEmbed`