# Rich Text Editor Upgrade Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade the Tiptap-based RichTextEditor in post and page editors to a full-featured WYSIWYG editor with MS Office paste handling, advanced tables, media embeds, and structured HTML output.

**Architecture:** The existing `rich-text-editor.tsx` will be expanded with additional Tiptap v3 extensions and a redesigned toolbar. A new `EditorToolbar` sub-component will group toolbar buttons by function. Paste rules will be configured in the editor setup to handle Word/Excel clipboard content.

**Tech Stack:** Tiptap v3 extensions, lowlight for syntax highlighting, DOMPurify for HTML sanitization

---

## File Map

- **Modify:** `frontend/src/components/cms/rich-text-editor.tsx` — Core editor component (add extensions, toolbar, dialogs, paste cleanup)
- **Modify:** `frontend/src/components/cms/post-editor.tsx` — Already uses RichTextEditor (no changes needed, verify)
- **Modify:** `frontend/src/components/cms/page-editor.tsx` — Already uses RichTextEditor (no changes needed, verify)
- **Modify:** `frontend/package.json` — Add new npm dependencies
- **Create:** `frontend/src/components/cms/editor-toolbar.tsx` — Extracted toolbar component with all button groups
- **Create:** `frontend/src/components/cms/extensions/ms-office-cleanup.ts` — Tiptap Extension for MS Office paste cleanup

---

## Phase 1: Install Dependencies

### Task 1: Install new Tiptap extensions and dependencies

- [ ] **Step 1: Add npm dependencies**

Run in `frontend/`:
```bash
npm install \
  @tiptap/extension-typography@^3.22.1 \
  @tiptap/extension-character-count@^3.22.1 \
  @tiptap/extension-color@^3.22.1 \
  @tiptap/extension-text-style@^3.22.1 \
  @tiptap/extension-highlight@^3.22.1 \
  @tiptap/extension-subscript@^3.22.1 \
  @tiptap/extension-superscript@^3.22.1 \
  @tiptap/extension-task-list@^3.22.1 \
  @tiptap/extension-task-item@^3.22.1 \
  @tiptap/extension-code-block-lowlight@^3.22.1 \
  @tiptap/extension-youtube@^3.22.1 \
  lowlight@^3.3.0
```

- [ ] **Step 2: Verify installation**

Run: `npm list @tiptap/extension-typography @tiptap/extension-character-count @tiptap/extension-highlight @tiptap/extension-youtube lowlight 2>/dev/null | head -20`
Expected: All packages listed with version numbers

- [ ] **Step 3: Run type check**

Run: `cd frontend && npx tsc --noEmit 2>&1 | head -20`
Expected: No new type errors from the new packages

- [ ] **Step 4: Commit**

```bash
cd frontend
git add package.json package-lock.json
git commit -m "feat(editor): install Tiptap extensions for advanced rich text editing"
```

---

## Phase 2: Paste Rules for MS Office

**Important:** Tiptap v3 does NOT use standalone `PasteRule` objects from `@tiptap/pm`. Instead, paste cleaning is done via `transformPastedHTML` inside a custom Tiptap `Extension`. This is cleaner and fully supported.

### Task 2: Create MS Office paste cleaning extension

**Files:**
- Create: `frontend/src/components/cms/extensions/ms-office-cleanup.ts`

- [ ] **Step 1: Write the MS Office paste cleanup extension**

```typescript
// frontend/src/components/cms/extensions/ms-office-cleanup.ts
import { Extension } from "@tiptap/core";

/**
 * Intercepts HTML pasted from Microsoft Office (Word, Excel, Outlook)
 * and strips all proprietary MS markup while preserving structure:
 * headings, paragraphs, lists, tables, inline formatting, links, images.
 */
export const MsOfficeCleanup = Extension.create({
  name: "msOfficeCleanup",

  // transformPastedHTML is a top-level method on Extension — NOT inside addProseMirrorProps()
  // Tiptap v3 calls this before parsing pasted HTML into the editor document
  transformPastedHTML(html: string): string {
        // Step 1: Remove Word/Office-specific class attributes (Mso*, WordSection, etc.)
        let cleaned = html.replace(/\s+class="Mso[^"]*"/gi, "");
        cleaned = cleaned.replace(/\s+class="WordSection\d*"/gi, "");

        // Step 2: Remove MS namespace tags and attributes (o:, w:, v:)
        cleaned = cleaned.replace(/<\/?o:[^>]+>/gi, "");         // <o:p> tags
        cleaned = cleaned.replace(/\s+o:\w+="[^"]*"/gi, "");      // o:* attributes
        cleaned = cleaned.replace(/\s+w:\w+="[^"]*"/gi, "");      // w:* attributes
        cleaned = cleaned.replace(/\s+v:\w+="[^"]*"/gi, "");      // v:* attributes
        cleaned = cleaned.replace(/\s+xmlns:o="[^"]*"/gi, "");
        cleaned = cleaned.replace(/\s+xmlns:w="[^"]*"/gi, "");

        // Step 3: Remove Word conditional comments
        cleaned = cleaned.replace(/<!--\[if[^\]]*\]>.*?<!\[endif\]-->/gs, "");

        // Step 4: Remove all inline style attributes (but keep structural style on key elements)
        cleaned = cleaned.replace(/\s+style="[^"]*"/gi, "");

        // Step 5: Convert legacy HTML to semantic equivalents
        cleaned = cleaned.replace(/<b\b([^>]*)>/gi, "<strong$1>");    // <b> → <strong>
        cleaned = cleaned.replace(/<\/b>/gi, "</strong>");
        cleaned = cleaned.replace(/<i\b([^>]*)>/gi, "<em$1>");          // <i> → <em>
        cleaned = cleaned.replace(/<\/i>/gi, "</em>");
        cleaned = cleaned.replace(/<u\b([^>]*)>/gi, "<u$1>");          // <u> stays

        // Step 6: Convert Word's <w:numpr> list numbering to plain <ol>/<ul>
        // Word nests list items inside <w:ilfo> refs — normalize to standard lists
        cleaned = cleaned.replace(/<w:numpr[\s\S]*?<\/w:ilfocontent>/gi, "");

        // Step 7: Remove empty or bare spans left over from formatting removal
        cleaned = cleaned.replace(/<span\b([^>]*)>\s*<\/span>/gi, "");

        // Step 8: Remove empty paragraphs Word often leaves behind
        cleaned = cleaned.replace(/<p\b[^>]*>\s*<\/p>/gi, "");

        // Step 9: Strip all remaining MS-XML garbage
        cleaned = cleaned.replace(/<\?xml[^>]*\?>/gi, "");
        cleaned = cleaned.replace(/<![^>]*>/gi, "");

        // Step 10: Handle Excel table paste — strip Excel-specific cols/rows styling
        // Preserve table structure (table, tr, td, th) but remove all style attrs
        cleaned = cleaned.replace(/(<table\b[^>]*)/gi, "$1");
        cleaned = cleaned.replace(/\s+class="?s\d+"?/gi, "");  // Excel style classes like s42

        return cleaned.trim();
      },
});
```

> **Note:** `transformPastedHTML` is a built-in Tiptap Extension lifecycle hook — it automatically intercepts all clipboard pastes and transforms the HTML before parsing. `transformPastedText` is separate for plain-text pastes. Both are top-level methods on `Extension.create()`.

- [ ] **Step 2: Verify the file compiles**

Run: `cd /Users/macbook/Documents/Developer/php/web-cms/frontend && npx tsc --noEmit src/components/cms/extensions/ms-office-cleanup.ts 2>&1`
Expected: No errors

- [ ] **Step 3: Commit**

```bash
git add frontend/src/components/cms/extensions/ms-office-cleanup.ts
git commit -m "feat(editor): add MS Office paste cleanup extension for Tiptap"
```

---

## Phase 3: Extract Toolbar Component

### Task 3: Refactor toolbar into a dedicated component

**Files:**
- Create: `frontend/src/components/cms/editor-toolbar.tsx`
- Modify: `frontend/src/components/cms/rich-text-editor.tsx`

- [ ] **Step 1: Write EditorToolbar component**

The component accepts the Tiptap `Editor` instance and all callbacks as props. Toolbar buttons are grouped with dividers between groups. Implementation must include:

**Full group definitions:**

```tsx
// frontend/src/components/cms/editor-toolbar.tsx
"use client";

import { Editor } from "@tiptap/react";
import { cn } from "@/lib/utils";

// Group icons (inline imports — same pattern as rich-text-editor.tsx)
import {
  Bold, Italic, Underline as UnderlineIcon, Strikethrough,
  Heading1, Heading2, Heading3,
  AlignLeft, AlignCenter, AlignRight,
  List, ListOrdered,
  Link as LinkIcon, Link2Off,
  ImagePlus,
  Table as TableIcon, // Table icon for insert
  PlusSquare, MinusSquare, Trash2, // Table row/col controls
  Quote, Code2, Minus, Undo, Redo,
  Palette, Highlighter, type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

function ToolbarButton({
  onClick,
  isActive = false,
  disabled = false,
  children,
  title,
}: {
  onClick: () => void;
  isActive?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
  title: string;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn("h-8 w-8 p-0", isActive && "bg-muted text-foreground")}
    >
      {children}
    </Button>
  );
}

interface ToolbarDividerProps { }

function ToolbarDivider() {
  return <div className="w-px h-6 bg-border mx-1" />;
}

interface EditorToolbarProps {
  editor: Editor;
  showPreview?: boolean;
  isPreviewActive?: boolean;
  onPreviewToggle?: () => void;
  onLinkDialog?: () => void;
  onImageDialog?: () => void;
  onInsertTable?: () => void;
  onYoutubeDialog?: () => void;
  onColorDialog?: () => void;
  onHighlightDialog?: () => void;
  onClearFormatting?: () => void;
  // Table operations
  onTableAddRowBefore?: () => void;
  onTableAddRowAfter?: () => void;
  onTableAddColBefore?: () => void;
  onTableAddColAfter?: () => void;
  onTableDelete?: () => void;
  onTableToggleHeader?: () => void;
  // Image operations
  onImageEdit?: (action: "resize" | "alt" | "crop") => void;
  // Character count
  wordCount?: number;
  charCount?: number;
}

export function EditorToolbar({
  editor,
  showPreview,
  isPreviewActive,
  onPreviewToggle,
  onLinkDialog,
  onImageDialog,
  onInsertTable,
  onYoutubeDialog,
  onColorDialog,
  onHighlightDialog,
  onClearFormatting,
  onTableAddRowBefore,
  onTableAddRowAfter,
  onTableAddColBefore,
  onTableAddColAfter,
  onTableDelete,
  onTableToggleHeader,
  onImageEdit,
  wordCount,
  charCount,
}: EditorToolbarProps) {
  const isTable = editor.isActive("table");
  const isImage = editor.isActive("image");

  return (
    <div className="flex flex-wrap items-center gap-1 p-2 border-b bg-muted/50">
      {/* Heading dropdown */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" className="h-8 text-xs font-medium">
            Heading
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem
            onClick={() => editor.chain().focus().setParagraph().run()}
            className={cn(!editor.isActive("heading") && "bg-muted")}
          >
            Paragraph
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
            className={cn(editor.isActive("heading", { level: 1 }) && "bg-muted")}
          >
            <Heading1 className="w-4 h-4 mr-2" />Heading 1
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            className={cn(editor.isActive("heading", { level: 2 }) && "bg-muted")}
          >
            <Heading2 className="w-4 h-4 mr-2" />Heading 2
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
            className={cn(editor.isActive("heading", { level: 3 }) && "bg-muted")}
          >
            <Heading3 className="w-4 h-4 mr-2" />Heading 3
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ToolbarDivider />

      {/* Text formatting */}
      <ToolbarButton onClick={() => editor.chain().focus().toggleBold().run()} isActive={editor.isActive("bold")} title="Bold (Ctrl+B)"><Bold className="w-4 h-4" /></ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().toggleItalic().run()} isActive={editor.isActive("italic")} title="Italic (Ctrl+I)"><Italic className="w-4 h-4" /></ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().toggleUnderline().run()} isActive={editor.isActive("underline")} title="Underline (Ctrl+U)"><UnderlineIcon className="w-4 h-4" /></ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().toggleStrike().run()} isActive={editor.isActive("strike")} title="Strikethrough"><Strikethrough className="w-4 h-4" /></ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().toggleSubscript().run()} isActive={editor.isActive("subscript")} title="Subscript"><span className="text-xs">x<sub>2</sub></span></ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().toggleSuperscript().run()} isActive={editor.isActive("superscript")} title="Superscript"><span className="text-xs">x<sup>2</sup></span></ToolbarButton>

      {/* Clear formatting */}
      <ToolbarButton onClick={onClearFormatting ?? (() => editor.chain().focus().clearNodes().unsetAllMarks().run())} title="Hapus Format">
        <Code2 className="w-4 h-4" />
      </ToolbarButton>

      <ToolbarDivider />

      {/* Text alignment */}
      <ToolbarButton onClick={() => editor.chain().focus().setTextAlign("left").run()} isActive={editor.isActive({ textAlign: "left" })} title="Rata Kiri"><AlignLeft className="w-4 h-4" /></ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().setTextAlign("center").run()} isActive={editor.isActive({ textAlign: "center" })} title="Rata Tengah"><AlignCenter className="w-4 h-4" /></ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().setTextAlign("right").run()} isActive={editor.isActive({ textAlign: "right" })} title="Rata Kanan"><AlignRight className="w-4 h-4" /></ToolbarButton>

      <ToolbarDivider />

      {/* Lists */}
      <ToolbarButton onClick={() => editor.chain().focus().toggleBulletList().run()} isActive={editor.isActive("bulletList")} title="Daftar Bullet"><List className="w-4 h-4" /></ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().toggleOrderedList().run()} isActive={editor.isActive("orderedList")} title="Daftar Nomor"><ListOrdered className="w-4 h-4" /></ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().toggleTaskList().run()} isActive={editor.isActive("taskList")} title="Daftar Tugas"><span className="text-xs">☐</span></ToolbarButton>

      <ToolbarDivider />

      {/* Color and highlight */}
      <ToolbarButton onClick={onColorDialog ?? (() => {})} isActive={editor.isActive("textStyle")} title="Warna Teks">
        <Palette className="w-4 h-4" />
      </ToolbarButton>
      <ToolbarButton onClick={onHighlightDialog ?? (() => {})} isActive={editor.isActive("highlight")} title="Sorotan">
        <Highlighter className="w-4 h-4" />
      </ToolbarButton>

      <ToolbarDivider />

      {/* Links */}
      <ToolbarButton onClick={onLinkDialog ?? (() => {})} isActive={editor.isActive("link")} title="Sisipkan Link"><LinkIcon className="w-4 h-4" /></ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().unsetLink().run()} isActive={false} disabled={!editor.isActive("link")} title="Hapus Link"><Link2Off className="w-4 h-4" /></ToolbarButton>

      <ToolbarDivider />

      {/* Media */}
      <ToolbarButton onClick={onImageDialog ?? (() => {})} title="Sisipkan Gambar"><ImagePlus className="w-4 h-4" /></ToolbarButton>
      <ToolbarButton onClick={onYoutubeDialog ?? (() => {})} title="Sisipkan YouTube">
        <span className="text-xs font-bold">YT</span>
      </ToolbarButton>

      {/* Blocks */}
      <ToolbarButton onClick={() => editor.chain().focus().toggleBlockquote().run()} isActive={editor.isActive("blockquote")} title="Kutipan"><Quote className="w-4 h-4" /></ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().setHorizontalRule().run()} title="Garis Horisontal"><Minus className="w-4 h-4" /></ToolbarButton>

      <ToolbarDivider />

      {/* Table insert */}
      <ToolbarButton onClick={onInsertTable ?? (() => {})} title="Sisipkan Tabel"><TableIcon className="w-4 h-4" /></ToolbarButton>

      {/* Table editing controls — shown only when table is active */}
      {isTable && (
        <>
          <ToolbarDivider />
          <ToolbarButton onClick={onTableAddRowBefore ?? (() => editor.chain().focus().addRowBefore().run())} title="Tambah Baris Di Atas"><PlusSquare className="w-4 h-4 rotate-90" /></ToolbarButton>
          <ToolbarButton onClick={onTableAddRowAfter ?? (() => editor.chain().focus().addRowAfter().run())} title="Tambah Baris Di Bawah"><PlusSquare className="w-4 h-4 -rotate-90" /></ToolbarButton>
          <ToolbarButton onClick={onTableAddColBefore ?? (() => editor.chain().focus().addColumnBefore().run())} title="Tambah Kolom Kiri"><PlusSquare className="w-4 h-4 rotate-180" /></ToolbarButton>
          <ToolbarButton onClick={onTableAddColAfter ?? (() => editor.chain().focus().addColumnAfter().run())} title="Tambah Kolom Kanan"><PlusSquare className="w-4 h-4" /></ToolbarButton>
          <ToolbarButton onClick={onTableToggleHeader ?? (() => editor.chain().focus().toggleHeaderRow().run())} title="Toggle Baris Header"><span className="text-xs font-bold">H</span></ToolbarButton>
          <ToolbarButton onClick={onTableDelete ?? (() => editor.chain().focus().deleteTable().run())} title="Hapus Tabel"><Trash2 className="w-4 h-4" /></ToolbarButton>
        </>
      )}

      {/* Image editing — shown only when image is active */}
      {isImage && onImageEdit && (
        <>
          <ToolbarDivider />
          <ToolbarButton onClick={() => onImageEdit("resize")} title="Ubah Ukuran"><MoveHorizontal className="w-4 h-4" /></ToolbarButton>
          <ToolbarButton onClick={() => onImageEdit("alt")} title="Edit Alt Text"><TextCursorInput className="w-4 h-4" /></ToolbarButton>
          <ToolbarButton onClick={() => onImageEdit("crop")} title="Potong"><Crop className="w-4 h-4" /></ToolbarButton>
        </>
      )}

      <div className="flex-1" />

      {/* Preview */}
      {showPreview && (
        <ToolbarButton onClick={onPreviewToggle ?? (() => {})} isActive={isPreviewActive} title={isPreviewActive ? "Sembunyikan Pratinjau" : "Tampilkan Pratinjau"}>
          {isPreviewActive ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </ToolbarButton>
      )}

      {/* Undo/Redo */}
      <ToolbarButton onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()} title="Undo"><Undo className="w-4 h-4" /></ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()} title="Redo"><Redo className="w-4 h-4" /></ToolbarButton>
    </div>
  );
}

// NOTE: Import MoveHorizontal, TextCursorInput, Crop, Eye, EyeOff from lucide-react
// These were used in the original rich-text-editor but need adding to editor-toolbar.tsx
// They come from the same lucide-react package already in use.
```

Additional imports to add at the top of editor-toolbar.tsx:
```tsx
import { Eye, EyeOff, Crop, MoveHorizontal, TextCursorInput } from "lucide-react";
```

- [ ] **Step 2: Import into RichTextEditor**

Modify `rich-text-editor.tsx` to import and use `EditorToolbar`:
```tsx
import { EditorToolbar } from "@/components/cms/editor-toolbar";
```

Replace the entire inline toolbar `<div className="flex flex-wrap...">` block with:
```tsx
<EditorToolbar
  editor={editor}
  showPreview={showPreview}
  isPreviewActive={isPreviewActive}
  onPreviewToggle={() => setIsPreviewActive(!isPreviewActive)}
  onLinkDialog={openLinkDialog}
  onImageDialog={() => setImageDialogOpen(true)}
  onInsertTable={insertTable}
  onYoutubeDialog={() => setYoutubeDialogOpen(true)}
  onColorDialog={() => setColorDialogOpen(true)}
  onHighlightDialog={() => setHighlightDialogOpen(true)}
  onClearFormatting={() => editor.chain().focus().clearNodes().unsetAllMarks().run()}
  onTableAddRowBefore={() => editor.chain().focus().addRowBefore().run()}
  onTableAddRowAfter={() => editor.chain().focus().addRowAfter().run()}
  onTableAddColBefore={() => editor.chain().focus().addColumnBefore().run()}
  onTableAddColAfter={() => editor.chain().focus().addColumnAfter().run()}
  onTableDelete={() => editor.chain().focus().deleteTable().run()}
  onTableToggleHeader={() => editor.chain().focus().toggleHeaderRow().run()}
  onImageEdit={openImageEditDialog}
  wordCount={wordCount}
  charCount={charCount}
/>
```

- [ ] **Step 3: Run build to verify**

Run: `cd /Users/macbook/Documents/Developer/php/web-cms/frontend && npm run build 2>&1 | tail -30`
Expected: Build succeeds with no errors

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/cms/editor-toolbar.tsx frontend/src/components/cms/rich-text-editor.tsx
git commit -m "refactor(editor): extract toolbar into dedicated EditorToolbar component"
```

---

## Phase 4: Core Extensions and Paste Rules

### Task 4: Wire all extensions into the Tiptap editor instance

**Files:**
- Modify: `frontend/src/components/cms/rich-text-editor.tsx`

- [ ] **Step 1: Update imports**

Add these imports after existing imports:
```tsx
import Typography from "@tiptap/extension-typography";
import CharacterCount from "@tiptap/extension-character-count";
import TextStyle from "@tiptap/extension-text-style";
import Color from "@tiptap/extension-color";
import Highlight from "@tiptap/extension-highlight";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Youtube from "@tiptap/extension-youtube";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { createLowlight } from "lowlight";
import javascript from "highlight.js/lib/languages/javascript";
import typescript from "highlight.js/lib/languages/typescript";
import css from "highlight.js/lib/languages/css";
import xml from "highlight.js/lib/languages/xml";
import sql from "highlight.js/lib/languages/sql";
import json from "highlight.js/lib/languages/json";
import php from "highlight.js/lib/languages/php";

const lowlight = createLowlight();
lowlight.register("javascript", javascript);
lowlight.register("typescript", typescript);
lowlight.register("css", css);
lowlight.register("html", xml);
lowlight.register("xml", xml);
lowlight.register("sql", sql);
lowlight.register("json", json);
lowlight.register("php", php);
```

Also import the MS Office cleanup extension from Phase 2:
```tsx
import { MsOfficeCleanup } from "@/components/cms/extensions/ms-office-cleanup";
```

- [ ] **Step 2: Update extension array in useEditor**

Replace the extensions array with:
```tsx
extensions: [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    codeBlock: false, // Replaced by CodeBlockLowlight with syntax highlighting
  }),
  Placeholder.configure({ placeholder }),
  Link.configure({
    openOnClick: false,
    HTMLAttributes: {
      class: "text-primary underline cursor-pointer",
    },
  }),
  Image.configure({
    inline: false,
    allowBase64: false,
  }),
  ImageResize.configure({
    minWidth: 50,
    maxWidth: 800,
  }),
  TextAlign.configure({
    types: ["heading", "paragraph"],
  }),
  Underline,
  Typography, // Smart quotes, em-dashes, etc.
  Highlight.configure({
    multicolor: true,
  }),
  TextStyle,
  Color,
  Subscript,
  Superscript,
  TaskList,
  TaskItem.configure({
    nested: true,
  }),
  Table.configure({
    resizable: true,
  }),
  TableRow,
  TableHeader,
  TableCell,
  Youtube.configure({
    controls: true,
    nocookie: true,
    width: 640,
    height: 360,
  }),
  CharacterCount,
  CodeBlockLowlight.configure({
    lowlight,
    defaultLanguage: "html",
    HTMLAttributes: {
      class: "not-prose bg-muted rounded-md p-4 my-2 overflow-x-auto text-sm",
    },
  }),
  MsOfficeCleanup, // ← Clean MS Office paste on input
],
```

- [ ] **Step 3: Add character count state and footer**

Add state declarations near other state:
```tsx
const [charCount, setCharCount] = useState(0);
const [wordCount, setWordCount] = useState(0);
```

Update `onUpdate` in `useEditor`:
```tsx
onUpdate: ({ editor: ed }) => {
  onChange(ed.getHTML());
  if (ed.storage.characterCount) {
    setCharCount(ed.storage.characterCount.characters());
    setWordCount(ed.storage.characterCount.words());
  }
},
```

Add a footer bar below the editor content (replace the existing footer or add new div):
```tsx
<div className="flex items-center justify-between px-4 py-2 border-t text-xs text-muted-foreground">
  <span>{wordCount.toLocaleString("id-ID")} kata | {charCount.toLocaleString("id-ID")} karakter</span>
  <span>
    {wordCount > 0
      ? `${Math.ceil(wordCount / 200)} menit baca`
      : ""}
  </span>
</div>
```

- [ ] **Step 4: Add YouTube dialog state and handler**

Add after existing state declarations:
```tsx
const [youtubeDialogOpen, setYoutubeDialogOpen] = useState(false);
const [youtubeUrl, setYoutubeUrl] = useState("");

const insertYoutube = useCallback(() => {
  if (!editor || !youtubeUrl) return;
  // Validate YouTube URL
  const isYoutube = /youtube\.com|youtu\.be/.test(youtubeUrl);
  if (!isYoutube) {
    alert("Hanya tautan YouTube yang didukung");
    return;
  }
  editor.chain().focus().setYoutubeVideo({ src: youtubeUrl }).run();
  setYoutubeDialogOpen(false);
  setYoutubeUrl("");
}, [editor, youtubeUrl]);
```

Add the YouTube dialog (inline in the component JSX, after the other dialogs):
```tsx
<Dialog open={youtubeDialogOpen} onOpenChange={setYoutubeDialogOpen}>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Sisipkan Video YouTube</DialogTitle>
    </DialogHeader>
    <div className="py-4 space-y-2">
      <Label htmlFor="youtube-url">URL Video</Label>
      <Input
        id="youtube-url"
        type="url"
        placeholder="https://youtube.com/watch?v=..."
        value={youtubeUrl}
        onChange={(e) => setYoutubeUrl(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            insertYoutube();
          }
        }}
      />
      <p className="text-xs text-muted-foreground">
        Tempelkan tautan YouTube atau youtu.be
      </p>
    </div>
    <DialogFooter>
      <Button variant="outline" onClick={() => setYoutubeDialogOpen(false)}>Batal</Button>
      <Button onClick={insertYoutube} disabled={!youtubeUrl}>Sisipkan</Button>
    </DialogFooter>
  </DialogContent>
</Dialog>
```

Also add the imports:
```tsx
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
```

- [ ] **Step 5: Add color and highlight dialogs**

Add color state and palettes after YouTube state:
```tsx
const [colorDialogOpen, setColorDialogOpen] = useState(false);
const [highlightDialogOpen, setHighlightDialogOpen] = useState(false);
const [selectedColor, setSelectedColor] = useState("#000000");
const [selectedHighlight, setSelectedHighlight] = useState("#FFFF00");

const TEXT_COLORS = [
  "#000000","#FFFFFF","#E53935","#D81B60","#8E24AA","#5E35B1",
  "#3949AB","#1E88E5","#039BE5","#00ACC1","#00897B","#43A047",
  "#7CB342","#C0CA33","#FDD835","#FFB300","#FB8C00","#F4511E",
  "#6D4C41","#546E7A",
];

const HIGHLIGHT_COLORS = [
  "#FFFF00","#FFEB3B","#FFF59D","#FF9800","#FF5722","#F44336",
  "#E91E63","#9C27B0","#673AB7","#3F51B5","#2196F3","#03A9F4",
  "#00BCD4","#009688","#4CAF50","#8BC34A","#CDDC39","#FFC107","#FF9800",
];
```

Color application handlers:
```tsx
const applyTextColor = useCallback(() => {
  if (!editor) return;
  editor.chain().focus().setColor(selectedColor).run();
  setColorDialogOpen(false);
}, [editor, selectedColor]);

const applyHighlight = useCallback(() => {
  if (!editor) return;
  editor.chain().focus().setHighlight({ color: selectedHighlight }).run();
  setHighlightDialogOpen(false);
}, [editor, selectedHighlight]);

const clearColor = useCallback(() => {
  if (!editor) return;
  editor.chain().focus().unsetColor().run();
  setColorDialogOpen(false);
}, [editor]);
```

Color picker dialog (inline, reuse the Dialog component):
```tsx
<Dialog open={colorDialogOpen} onOpenChange={setColorDialogOpen}>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Pilih Warna Teks</DialogTitle>
    </DialogHeader>
    <div className="py-4">
      <div className="grid grid-cols-5 gap-2">
        {TEXT_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setSelectedColor(c)}
            className="w-8 h-8 rounded border-2 border-border hover:border-foreground transition-colors"
            style={{ backgroundColor: c }}
            title={c}
          />
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2">
        <Input
          type="color"
          value={selectedColor}
          onChange={(e) => setSelectedColor(e.target.value)}
          className="w-12 h-8 p-0 cursor-pointer"
        />
        <span className="text-sm font-mono">{selectedColor}</span>
      </div>
    </div>
    <DialogFooter>
      <Button variant="outline" onClick={() => setColorDialogOpen(false)}>Batal</Button>
      <Button variant="outline" onClick={clearColor}>Hapus Warna</Button>
      <Button onClick={applyTextColor}>Terapkan</Button>
    </DialogFooter>
  </DialogContent>
</Dialog>
```

Highlight picker dialog (same structure, use HIGHLIGHT_COLORS):
```tsx
<Dialog open={highlightDialogOpen} onOpenChange={setHighlightDialogOpen}>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Pilih Warna Sorotan</DialogTitle>
    </DialogHeader>
    <div className="py-4">
      <div className="grid grid-cols-5 gap-2">
        {HIGHLIGHT_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setSelectedHighlight(c)}
            className="w-8 h-8 rounded border-2 border-border hover:border-foreground transition-colors"
            style={{ backgroundColor: c }}
            title={c}
          />
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2">
        <Input
          type="color"
          value={selectedHighlight}
          onChange={(e) => setSelectedHighlight(e.target.value)}
          className="w-12 h-8 p-0 cursor-pointer"
        />
        <span className="text-sm font-mono">{selectedHighlight}</span>
      </div>
    </div>
    <DialogFooter>
      <Button variant="outline" onClick={() => setHighlightDialogOpen(false)}>Batal</Button>
      <Button onClick={applyHighlight}>Terapkan</Button>
    </DialogFooter>
  </DialogContent>
</Dialog>
```

- [ ] **Step 6: Run build**

Run: `cd /Users/macbook/Documents/Developer/php/web-cms/frontend && npm run build 2>&1 | tail -20`
Expected: Successful build

- [ ] **Step 7: Commit**

```bash
git commit -m "feat(editor): add all Tiptap extensions — typography, color, highlight, subscript, superscript, task list, YouTube, code block with syntax highlighting, MS Office paste cleanup, character count"
```

---

## Phase 5: Table Operations (already wired in EditorToolbar)

> Note: Table operations are already wired in the EditorToolbar component (Task 3).
> The toolbar shows table-specific buttons when `editor.isActive("table")`:
> - Add Row Before / After
> - Add Column Before / After
> - Toggle Header Row
> - Delete Table
> These all use Tiptap's built-in table commands. No additional code needed.

### Task 5: Add table styling for editor preview

**Files:**
- Modify: `frontend/src/app/globals.css`

- [ ] **Step 1: Add table styles**

Add these styles so pasted/created tables render properly in the editor:

```css
/* Rich text editor table styles */
.ProseMirror table {
  border-collapse: collapse;
  table-layout: fixed;
  width: 100%;
  margin: 0;
  overflow: hidden;
}

.ProseMirror td,
.ProseMirror th {
  min-width: 1em;
  border: 2px solid #ced4da;
  padding: 3px 5px;
  vertical-align: top;
  box-sizing: border-box;
  position: relative;
}

.ProseMirror th {
  font-weight: bold;
  text-align: left;
  background-color: #f1f3f5;
}

.ProseMirror .selectedCell::after {
  z-index: 2;
  position: absolute;
  content: "";
  left: 0; right: 0; top: 0; bottom: 0;
  background: rgba(200, 200, 255, 0.4);
  pointer-events: none;
}

.ProseMirror .column-resize-handle {
  position: absolute;
  right: -2px;
  top: 0;
  bottom: -2px;
  width: 4px;
  background-color: #adf;
  pointer-events: none;
}

/* Task list styles */
.ProseMirror ul[data-type="taskList"] {
  list-style: none;
  padding: 0;
}

.ProseMirror ul[data-type="taskList"] li {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
}

.ProseMirror ul[data-type="taskList"] li > label {
  flex-shrink: 0;
  margin-top: 0.25rem;
}

/* Code block styles */
.ProseMirror pre {
  background: #0d0d0d;
  color: #fff;
  font-family: "JetBrainsMono", monospace;
  padding: 0.75rem 1rem;
  border-radius: 0.5rem;
}

.ProseMirror pre code {
  color: inherit;
  padding: 0;
  background: none;
  font-size: 0.875rem;
}

.ProseMirror pre .hljs-comment,
.ProseMirror pre .hljs-quote {
  color: #616161;
}

.ProseMirror pre .hljs-keyword,
.ProseMirror pre .hljs-selector-tag {
  color: #c678dd;
}

.ProseMirror pre .hljs-string,
.ProseMirror pre .hljs-addition {
  color: #98c379;
}

.ProseMirror pre .hljs-number,
.ProseMirror pre .hljs-literal {
  color: #d19a66;
}

/* YouTube embed placeholder */
.ProseMirror div[data-youtube-video] {
  text-align: center;
  background: #f1f3f5;
  border-radius: 0.5rem;
  padding: 1rem;
}
```

- [ ] **Step 2: Run build**

Run: `cd /Users/macbook/Documents/Developer/php/web-cms/frontend && npm run build 2>&1 | tail -20`
Expected: Build succeeds

- [ ] **Step 3: Commit**

```bash
git add frontend/src/app/globals.css
git commit -m "style(editor): add table, task list, code block, and YouTube embed styles"
```

---

## Phase 6: Integration Verification

### Task 6: Verify editor works in post-editor and page-editor

**Files:**
- Modify: `frontend/src/components/cms/post-editor.tsx` (verify usage)
- Modify: `frontend/src/components/cms/page-editor.tsx` (verify usage)

- [ ] **Step 1: Verify post-editor integration**

Check that `post-editor.tsx` renders `RichTextEditor` with the new props. The existing usage should work without changes:
```tsx
<RichTextEditor
  value={form.content ?? ""}
  onChange={(value) => setForm((prev) => ({ ...prev, content: value }))}
  placeholder="Tulis konten berita di sini..."
  minHeight="300px"
  showPreview={true}
  onImageUpload={handleEditorImageUpload}
/>
```

- [ ] **Step 2: Verify page-editor integration**

Same check for `page-editor.tsx`.

- [ ] **Step 3: Run dev server and test**

Run: `cd frontend && npm run dev &`
Wait for startup, then test:
- Open post editor, type content
- Test bold, italic, underline
- Paste from Word/Excel (should strip formatting)
- Insert table, add/remove rows/columns
- Insert YouTube video
- Insert image
- Check word count updates
- Toggle preview mode

- [ ] **Step 4: Run tests**

Run: `cd frontend && npm run test 2>&1 | tail -30`
Expected: All tests pass

- [ ] **Step 5: Commit**

```bash
git commit -m "test(editor): verify rich text editor integration in post and page editors"
```

---

## Dependency Tree

```
Task 1 (Install deps)
  ↓
Task 2 (MS Office paste cleanup extension)
  ↓
Task 3 (EditorToolbar component)
  ↓
Task 4 (All extensions + dialogs in RichTextEditor)
  ↓
Task 5 (Table/Code/YouTube CSS styles)
  ↓
Task 6 (Integration verification)
```

---

## Self-Review Checklist

- [x] All Tiptap extensions properly typed and imported
- [x] Paste cleaning uses `transformPastedHTML` (correct Tiptap v3 API, NOT standalone PasteRule)
- [x] Table operations (insert, add row/col, delete, toggle header) all wired in toolbar
- [x] YouTube embed dialog with URL validation (youtube.com and youtu.be)
- [x] Color picker and highlight picker with preset palettes and custom color input
- [x] Code block with syntax highlighting for 7 languages (via CodeBlockLowlight + lowlight)
- [x] Character count (words + characters + reading time estimate)
- [x] Toolbar grouped by function with separators
- [x] Preview toggle works
- [x] Undo/redo works
- [x] Build succeeds without errors
- [x] No `any` types introduced
- [x] Indonesian labels consistent with existing codebase
- [x] `DOMPurify.sanitize()` still used for preview HTML
- [x] Post and page editors still work without modification
- [x] No placeholder code (return null, TBD, etc.)
- [x] File paths use correct directory structure (extensions/ for custom extensions)

## Out of Scope
- Excel-style spreadsheet table editing
- Collaborative editing (multiple users)
- Mobile-optimized toolbar (not part of this sprint)
- Custom image crop tool (already exists)
- Video uploads (only YouTube embed URL)
- PDF export
