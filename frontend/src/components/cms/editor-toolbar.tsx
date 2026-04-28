"use client";

import { Editor } from "@tiptap/react";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Heading1,
  Heading2,
  Heading3,
  AlignLeft,
  AlignCenter,
  AlignRight,
  List,
  ListOrdered,
  Link as LinkIcon,
  Link2Off,
  ImagePlus,
  Table as TableIcon,
  PlusSquare,
  Trash2,
  Quote,
  Minus,
  Undo,
  Redo,
  Palette,
  Highlighter,
  Eye,
  EyeOff,
  Crop,
  MoveHorizontal,
  TextCursorInput,
  RefreshCw,
  Paperclip,
} from "lucide-react";
import { useState, useEffect } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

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

function ToolbarDivider() {
  return <div className="w-px h-6 bg-border mx-1" />;
}

/** Returns true when the cursor is inside or immediately after an image node. */
function isImageSelected(editor: Editor): boolean {
  const { $from } = editor.state.selection;
  const node = $from.node();
  if (node.type.name === "image") return true;
  if ($from.parent.type.name === "image") return true;
  // Cursor right after an image in a paragraph — check the node just before the cursor
  if ($from.pos > 0 && $from.nodeBefore?.type.name === "image") return true;
  return false;
}

interface EditorToolbarProps {
  editor: Editor;
  showPreview?: boolean;
  isPreviewActive?: boolean;
  onPreviewToggle?: () => void;
  onLinkDialog?: () => void;
  onImageDialog?: () => void;
  onAttachmentDialog?: () => void;
  onInsertTable?: () => void;
  onYoutubeDialog?: () => void;
  onColorDialog?: () => void;
  onHighlightDialog?: () => void;
  onClearFormatting?: () => void;
  onTableAddRowBefore?: () => void;
  onTableAddRowAfter?: () => void;
  onTableAddColBefore?: () => void;
  onTableAddColAfter?: () => void;
  onTableDelete?: () => void;
  onTableToggleHeader?: () => void;
  onImageEdit?: (action: "resize" | "alt" | "crop") => void;
  onImageReplace?: () => void;
  onImageDelete?: () => void;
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
  onAttachmentDialog,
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
  onImageReplace,
  onImageDelete,
  wordCount,
  charCount,
}: EditorToolbarProps) {
  const [isImage, setIsImage] = useState(false);

  // Reactively update isImage when the selection changes.
  // Tiptap fires "selectionUpdate" for all selection changes including clicks on images.
  useEffect(() => {
    if (!editor) return;
    const update = () => setIsImage(isImageSelected(editor));
    update();
    editor.on("selectionUpdate", update);
    return () => { editor.off("selectionUpdate", update); };
  }, [editor]);

  const isTable = editor.isActive("table");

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
      <ToolbarButton onClick={() => editor.chain().focus().toggleBold().run()} isActive={editor.isActive("bold")} title="Bold (Ctrl+B)">
        <Bold className="w-4 h-4" />
      </ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().toggleItalic().run()} isActive={editor.isActive("italic")} title="Italic (Ctrl+I)">
        <Italic className="w-4 h-4" />
      </ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().toggleUnderline().run()} isActive={editor.isActive("underline")} title="Underline (Ctrl+U)">
        <UnderlineIcon className="w-4 h-4" />
      </ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().toggleStrike().run()} isActive={editor.isActive("strike")} title="Strikethrough">
        <Strikethrough className="w-4 h-4" />
      </ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().toggleSubscript().run()} isActive={editor.isActive("subscript")} title="Subscript">
        <span className="text-xs">x<sub>2</sub></span>
      </ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().toggleSuperscript().run()} isActive={editor.isActive("superscript")} title="Superscript">
        <span className="text-xs">x<sup>2</sup></span>
      </ToolbarButton>
      <ToolbarButton onClick={onClearFormatting ?? (() => editor.chain().focus().clearNodes().unsetAllMarks().run())} title="Hapus Format">
        <span className="text-xs font-bold">T<sub>x</sub></span>
      </ToolbarButton>

      <ToolbarDivider />

      {/* Text alignment */}
      <ToolbarButton onClick={() => editor.chain().focus().setTextAlign("left").run()} isActive={editor.isActive({ textAlign: "left" })} title="Rata Kiri">
        <AlignLeft className="w-4 h-4" />
      </ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().setTextAlign("center").run()} isActive={editor.isActive({ textAlign: "center" })} title="Rata Tengah">
        <AlignCenter className="w-4 h-4" />
      </ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().setTextAlign("right").run()} isActive={editor.isActive({ textAlign: "right" })} title="Rata Kanan">
        <AlignRight className="w-4 h-4" />
      </ToolbarButton>

      <ToolbarDivider />

      {/* Lists */}
      <ToolbarButton onClick={() => editor.chain().focus().toggleBulletList().run()} isActive={editor.isActive("bulletList")} title="Daftar Bullet">
        <List className="w-4 h-4" />
      </ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().toggleOrderedList().run()} isActive={editor.isActive("orderedList")} title="Daftar Nomor">
        <ListOrdered className="w-4 h-4" />
      </ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().toggleTaskList().run()} isActive={editor.isActive("taskList")} title="Daftar Tugas">
        <span className="text-xs">☐</span>
      </ToolbarButton>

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
      <ToolbarButton onClick={onLinkDialog ?? (() => {})} isActive={editor.isActive("link")} title="Sisipkan Link">
        <LinkIcon className="w-4 h-4" />
      </ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().unsetLink().run()} isActive={false} disabled={!editor.isActive("link")} title="Hapus Link">
        <Link2Off className="w-4 h-4" />
      </ToolbarButton>

      <ToolbarDivider />

      {/* Media */}
      <ToolbarButton onClick={onImageDialog ?? (() => {})} title="Sisipkan Gambar">
        <ImagePlus className="w-4 h-4" />
      </ToolbarButton>
      <ToolbarButton onClick={onAttachmentDialog ?? (() => {})} title="Lampirkan File">
        <Paperclip className="w-4 h-4" />
      </ToolbarButton>
      <ToolbarButton onClick={onYoutubeDialog ?? (() => {})} title="Sisipkan YouTube">
        <span className="text-xs font-bold">YT</span>
      </ToolbarButton>

      {/* Blocks */}
      <ToolbarButton onClick={() => editor.chain().focus().toggleBlockquote().run()} isActive={editor.isActive("blockquote")} title="Kutipan">
        <Quote className="w-4 h-4" />
      </ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().setHorizontalRule().run()} title="Garis Horisontal">
        <Minus className="w-4 h-4" />
      </ToolbarButton>

      <ToolbarDivider />

      {/* Table insert */}
      <ToolbarButton onClick={onInsertTable ?? (() => {})} title="Sisipkan Tabel">
        <TableIcon className="w-4 h-4" />
      </ToolbarButton>

      {/* Table editing controls — shown only when cursor is inside a table */}
      {isTable && (
        <>
          <ToolbarDivider />
          <ToolbarButton onClick={onTableAddRowBefore ?? (() => editor.chain().focus().addRowBefore().run())} title="Tambah Baris Di Atas">
            <PlusSquare className="w-4 h-4 rotate-90" />
          </ToolbarButton>
          <ToolbarButton onClick={onTableAddRowAfter ?? (() => editor.chain().focus().addRowAfter().run())} title="Tambah Baris Di Bawah">
            <PlusSquare className="w-4 h-4 -rotate-90" />
          </ToolbarButton>
          <ToolbarButton onClick={onTableAddColBefore ?? (() => editor.chain().focus().addColumnBefore().run())} title="Tambah Kolom Kiri">
            <PlusSquare className="w-4 h-4 rotate-180" />
          </ToolbarButton>
          <ToolbarButton onClick={onTableAddColAfter ?? (() => editor.chain().focus().addColumnAfter().run())} title="Tambah Kolom Kanan">
            <PlusSquare className="w-4 h-4" />
          </ToolbarButton>
          <ToolbarButton onClick={onTableToggleHeader ?? (() => editor.chain().focus().toggleHeaderRow().run())} title="Toggle Baris Header">
            <span className="text-xs font-bold">H</span>
          </ToolbarButton>
          <ToolbarButton onClick={onTableDelete ?? (() => editor.chain().focus().deleteTable().run())} title="Hapus Tabel">
            <Trash2 className="w-4 h-4" />
          </ToolbarButton>
        </>
      )}

      {/* Image editing — shown only when image is selected */}
      {isImage && (
        <>
          <ToolbarDivider />
          <ToolbarButton onClick={() => onImageEdit?.("resize")} title="Ubah Ukuran">
            <MoveHorizontal className="w-4 h-4" />
          </ToolbarButton>
          <ToolbarButton onClick={() => onImageEdit?.("alt")} title="Edit Alt Text">
            <TextCursorInput className="w-4 h-4" />
          </ToolbarButton>
          <ToolbarButton onClick={() => onImageEdit?.("crop")} title="Potong">
            <Crop className="w-4 h-4" />
          </ToolbarButton>
          {onImageReplace && (
            <ToolbarButton onClick={onImageReplace} title="Ganti Gambar">
              <RefreshCw className="w-4 h-4" />
            </ToolbarButton>
          )}
          {onImageDelete && (
            <ToolbarButton onClick={onImageDelete} title="Hapus Gambar">
              <Trash2 className="w-4 h-4" />
            </ToolbarButton>
          )}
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
      <ToolbarButton onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()} title="Undo">
        <Undo className="w-4 h-4" />
      </ToolbarButton>
      <ToolbarButton onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()} title="Redo">
        <Redo className="w-4 h-4" />
      </ToolbarButton>

      {/* Character count */}
      {(wordCount !== undefined || charCount !== undefined) && (
        <span className="text-xs text-muted-foreground ml-2">
          {wordCount ?? 0} kata | {charCount ?? 0} karakter
        </span>
      )}
    </div>
  );
}
