"use client";

import Link from "@tiptap/extension-link";
import { ImageResize } from "tiptap-extension-resize-image";
import Image from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import { Table } from "@tiptap/extension-table";
import { TableCell } from "@tiptap/extension-table-cell";
import { TableHeader } from "@tiptap/extension-table-header";
import { TableRow } from "@tiptap/extension-table-row";
import TextAlign from "@tiptap/extension-text-align";
import Underline from "@tiptap/extension-underline";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import DOMPurify from "dompurify";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  ImagePlus,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Link as LinkIcon,
  Link2Off,
  Table as TableIcon,
  Undo,
  Redo,
  Minus,
  Eye,
  EyeOff,
  Crop,
  MoveHorizontal,
  TextCursorInput,
} from "lucide-react";
import { useCallback, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

import { ImageResizeDialog } from "@/components/cms/image-resize-dialog";
import { ImageAltDialog } from "@/components/cms/image-alt-dialog";
import { ImageCropDialog } from "@/components/cms/image-crop-dialog";

// Toolbar button component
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
      className={cn(
        "h-8 w-8 p-0",
        isActive && "bg-muted text-foreground"
      )}
    >
      {children}
    </Button>
  );
}

interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  minHeight?: string;
  showPreview?: boolean;
  onImageUpload?: (file: File) => Promise<string>;
}

export function RichTextEditor({
  value,
  onChange,
  placeholder = "Tulis konten di sini...",
  className,
  minHeight = "200px",
  showPreview = false,
  onImageUpload,
}: RichTextEditorProps) {
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [isPreviewActive, setIsPreviewActive] = useState(false);
  const [imageDialogOpen, setImageDialogOpen] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageAlt, setImageAlt] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);

  // Image editing state
  const [resizeDialogOpen, setResizeDialogOpen] = useState(false);
  const [altDialogOpen, setAltDialogOpen] = useState(false);
  const [cropDialogOpen, setCropDialogOpen] = useState(false);
  const [selectedImageSrc, setSelectedImageSrc] = useState("");
  const [selectedImageAlt, setSelectedImageAlt] = useState("");
  const [selectedImageWidth, setSelectedImageWidth] = useState(0);
  const [selectedImageHeight, setSelectedImageHeight] = useState(0);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2, 3],
        },
      }),
      Placeholder.configure({
        placeholder,
      }),
      Link.configure({
        openOnClick: false,
        HTMLAttributes: {
          class: "text-primary underline cursor-pointer",
        },
      }),
      Image,
      ImageResize.configure({
        minWidth: 50,
        maxWidth: 800,
      }),
      TextAlign.configure({
        types: ["heading", "paragraph"],
      }),
      Underline,
      Table.configure({
        resizable: false,
      }),
      TableRow,
      TableHeader,
      TableCell,
    ],
    content: value || "",
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getHTML());
    },
    editorProps: {
      attributes: {
        class: "prose prose-sm sm:prose-base dark:prose-invert max-w-none focus:outline-none",
        style: `min-height: ${minHeight}`,
      },
    },
  });

  const handleSetLink = useCallback(() => {
    if (!editor) return;

    if (linkUrl) {
      editor
        .chain()
        .focus()
        .extendMarkRange("link")
        .setLink({ href: linkUrl })
        .run();
    } else {
      editor.chain().focus().unsetLink().run();
    }
    setLinkDialogOpen(false);
    setLinkUrl("");
  }, [editor, linkUrl]);

  const openLinkDialog = useCallback(() => {
    if (!editor) return;
    const previousUrl = editor.getAttributes("link").href;
    setLinkUrl(previousUrl || "");
    setLinkDialogOpen(true);
  }, [editor]);

  const insertTable = useCallback(() => {
    if (!editor) return;
    editor
      .chain()
      .focus()
      .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
      .run();
  }, [editor]);

  // Image upload flow
  const handleImageUpload = useCallback(async () => {
    if (!editor || !imageFile || !onImageUpload) return;
    setUploadingImage(true);
    try {
      const url = await onImageUpload(imageFile);
      editor.chain().focus().setImage({ src: url, alt: imageAlt || undefined }).run();
      setImageDialogOpen(false);
      setImageFile(null);
      setImageAlt("");
    } catch {
      // Let parent handle errors; no-op here
    } finally {
      setUploadingImage(false);
    }
  }, [editor, imageFile, imageAlt, onImageUpload]);

  const getSelectedImageAttrs = useCallback(() => {
    if (!editor) return null;
    const { state } = editor;
    const { from } = state.selection;
    const node = state.doc.nodeAt(from);
    if (node && node.type.name === "image") {
      return {
        src: node.attrs.src || "",
        alt: node.attrs.alt || "",
        width: node.attrs.width || 0,
        height: node.attrs.height || 0,
      };
    }
    return null;
  }, [editor]);

  const openImageEditDialog = useCallback(
    (dialog: "resize" | "alt" | "crop") => {
      const attrs = getSelectedImageAttrs();
      if (!attrs) return;
      setSelectedImageSrc(attrs.src);
      setSelectedImageAlt(attrs.alt);
      setSelectedImageWidth(attrs.width);
      setSelectedImageHeight(attrs.height);
      if (dialog === "resize") setResizeDialogOpen(true);
      else if (dialog === "alt") setAltDialogOpen(true);
      else setCropDialogOpen(true);
    },
    [getSelectedImageAttrs]
  );

  const handleImageResize = useCallback(
    (width: number, height: number) => {
      if (!editor) return;
      editor.chain().focus().setNodeSelection(editor.state.selection.from).run();
      const attrs = getSelectedImageAttrs();
      if (!attrs) return;
      editor
        .chain()
        .focus()
        .setImage({ src: attrs.src, alt: attrs.alt || undefined, width, height })
        .run();
      setResizeDialogOpen(false);
    },
    [editor, getSelectedImageAttrs]
  );

  const handleImageAltSave = useCallback(
    (alt: string) => {
      if (!editor) return;
      const attrs = getSelectedImageAttrs();
      if (!attrs) return;
      editor
        .chain()
        .focus()
        .setImage({ src: attrs.src, alt: alt || undefined })
        .run();
      setAltDialogOpen(false);
    },
    [editor, getSelectedImageAttrs]
  );

  const handleImageCropComplete = useCallback(
    async (file: File) => {
      if (!editor || !onImageUpload) return;
      try {
        const url = await onImageUpload(file);
        const attrs = getSelectedImageAttrs();
        editor
          .chain()
          .focus()
          .setImage({
            src: url,
            alt: attrs?.alt || undefined,
          })
          .run();
      } catch {
        // Parent handles errors
      }
      setCropDialogOpen(false);
    },
    [editor, onImageUpload, getSelectedImageAttrs]
  );

  if (!editor) {
    return (
      <div
        className={cn(
          "border border-input rounded-md bg-background p-4",
          className
        )}
        style={{ minHeight }}
      >
        <div className="animate-pulse space-y-2">
          <div className="h-4 bg-muted rounded w-1/4" />
          <div className="h-4 bg-muted rounded w-3/4" />
          <div className="h-4 bg-muted rounded w-1/2" />
        </div>
      </div>
    );
  }

  return (
    <div className={cn("border border-input rounded-md overflow-hidden", className)}>
      {/* Toolbar */}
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
              onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
              className={cn(editor.isActive("heading", { level: 1 }) && "bg-muted")}
            >
              <Heading1 className="w-4 h-4 mr-2" />
              Heading 1
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
              className={cn(editor.isActive("heading", { level: 2 }) && "bg-muted")}
            >
              <Heading2 className="w-4 h-4 mr-2" />
              Heading 2
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
              className={cn(editor.isActive("heading", { level: 3 }) && "bg-muted")}
            >
              <Heading3 className="w-4 h-4 mr-2" />
              Heading 3
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <div className="w-px h-6 bg-border mx-1" />

        {/* Text formatting */}
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleBold().run()}
          isActive={editor.isActive("bold")}
          title="Bold"
        >
          <Bold className="w-4 h-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleItalic().run()}
          isActive={editor.isActive("italic")}
          title="Italic"
        >
          <Italic className="w-4 h-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          isActive={editor.isActive("underline")}
          title="Underline"
        >
          <UnderlineIcon className="w-4 h-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleStrike().run()}
          isActive={editor.isActive("strike")}
          title="Strikethrough"
        >
          <Strikethrough className="w-4 h-4" />
        </ToolbarButton>

        <div className="w-px h-6 bg-border mx-1" />

        {/* Text alignment */}
        <ToolbarButton
          onClick={() => editor.chain().focus().setTextAlign("left").run()}
          isActive={editor.isActive({ textAlign: "left" })}
          title="Align Left"
        >
          <AlignLeft className="w-4 h-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().setTextAlign("center").run()}
          isActive={editor.isActive({ textAlign: "center" })}
          title="Align Center"
        >
          <AlignCenter className="w-4 h-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().setTextAlign("right").run()}
          isActive={editor.isActive({ textAlign: "right" })}
          title="Align Right"
        >
          <AlignRight className="w-4 h-4" />
        </ToolbarButton>

        <div className="w-px h-6 bg-border mx-1" />

        {/* Lists */}
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          isActive={editor.isActive("bulletList")}
          title="Bullet List"
        >
          <List className="w-4 h-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          isActive={editor.isActive("orderedList")}
          title="Numbered List"
        >
          <ListOrdered className="w-4 h-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
          isActive={editor.isActive("blockquote")}
          title="Blockquote"
        >
          <Quote className="w-4 h-4" />
        </ToolbarButton>

        <div className="w-px h-6 bg-border mx-1" />

        {/* Links */}
        <ToolbarButton
          onClick={openLinkDialog}
          isActive={editor.isActive("link")}
          title="Insert Link"
        >
          <LinkIcon className="w-4 h-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().unsetLink().run()}
          isActive={false}
          disabled={!editor.isActive("link")}
          title="Remove Link"
        >
          <Link2Off className="w-4 h-4" />
        </ToolbarButton>

        <div className="w-px h-6 bg-border mx-1" />

        {/* Image upload button */}
        <ToolbarButton
          onClick={() => setImageDialogOpen(true)}
          isActive={false}
          disabled={!onImageUpload}
          title="Sisipkan Gambar"
        >
          <ImagePlus className="w-4 h-4" />
        </ToolbarButton>

        {/* Image editing buttons — visible when image selected */}
        {editor.isActive("image") && (
          <>
            <ToolbarButton
              onClick={() => openImageEditDialog("resize")}
              isActive={false}
              title="Ubah Ukuran Gambar"
            >
              <MoveHorizontal className="w-4 h-4" />
            </ToolbarButton>
            <ToolbarButton
              onClick={() => openImageEditDialog("alt")}
              isActive={false}
              title="Edit Teks Alternatif"
            >
              <TextCursorInput className="w-4 h-4" />
            </ToolbarButton>
            <ToolbarButton
              onClick={() => openImageEditDialog("crop")}
              isActive={false}
              title="Potong Gambar"
            >
              <Crop className="w-4 h-4" />
            </ToolbarButton>
          </>
        )}

        {/* Table */}
        <ToolbarButton
          onClick={insertTable}
          isActive={false}
          title="Insert Table"
        >
          <TableIcon className="w-4 h-4" />
        </ToolbarButton>

        {/* Horizontal rule */}
        <ToolbarButton
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
          isActive={false}
          title="Horizontal Rule"
        >
          <Minus className="w-4 h-4" />
        </ToolbarButton>

        <div className="flex-1" />

        {/* Preview toggle - only show if enabled */}
        {showPreview && (
          <ToolbarButton
            onClick={() => setIsPreviewActive(!isPreviewActive)}
            isActive={isPreviewActive}
            title={isPreviewActive ? "Sembunyikan Pratinjau" : "Tampilkan Pratinjau"}
          >
            {isPreviewActive ? (
              <EyeOff className="w-4 h-4" />
            ) : (
              <Eye className="w-4 h-4" />
            )}
          </ToolbarButton>
        )}

        {/* Undo/Redo */}
        <ToolbarButton
          onClick={() => editor.chain().focus().undo().run()}
          isActive={false}
          disabled={!editor.can().undo()}
          title="Undo"
        >
          <Undo className="w-4 h-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().redo().run()}
          isActive={false}
          disabled={!editor.can().redo()}
          title="Redo"
        >
          <Redo className="w-4 h-4" />
        </ToolbarButton>
      </div>

      {/* Editor content */}
      <div className="relative">
        {isPreviewActive ? (
          <div className="p-4 overflow-auto" style={{ minHeight }}>
            {editor?.getHTML() || value ? (
              <div
                className="prose prose-sm sm:prose-base dark:prose-invert max-w-none"
                dangerouslySetInnerHTML={{
                  __html: DOMPurify.sanitize(editor?.getHTML() ?? value),
                }}
              />
            ) : (
              <p className="text-muted-foreground italic">Tidak ada konten untuk ditampilkan</p>
            )}
          </div>
        ) : (
          <EditorContent
            editor={editor}
            className="p-4 focus-within:ring-0 [&_.ProseMirror]:outline-none [&_.ProseMirror]:min-h-[200px]"
          />
        )}
      </div>

      {/* Link dialog */}
      <Dialog open={linkDialogOpen} onOpenChange={setLinkDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Insert Link</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <div className="space-y-2">
              <Label htmlFor="link-url">URL</Label>
              <Input
                id="link-url"
                type="url"
                placeholder="https://example.com"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSetLink();
                  }
                }}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLinkDialogOpen(false)}>
              Batal
            </Button>
            <Button onClick={handleSetLink}>Simpan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Image dialog */}
      <Dialog open={imageDialogOpen} onOpenChange={setImageDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Sisipkan Gambar</DialogTitle>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="image-file">Pilih Gambar</Label>
              <Input
                id="image-file"
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                onChange={(e) => {
                  if (e.target.files?.[0]) {
                    setImageFile(e.target.files[0]);
                  }
                }}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="image-alt">Teks Alternatif (opsional)</Label>
              <Input
                id="image-alt"
                value={imageAlt}
                onChange={(e) => setImageAlt(e.target.value)}
                placeholder="Deskripsi gambar untuk aksesibilitas"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setImageDialogOpen(false); setImageFile(null); setImageAlt(""); }}>
              Batal
            </Button>
            <Button onClick={handleImageUpload} disabled={!imageFile || uploadingImage}>
              {uploadingImage ? "Mengunggah..." : "Sisipkan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Image resize dialog */}
      <ImageResizeDialog
        open={resizeDialogOpen}
        onOpenChange={setResizeDialogOpen}
        currentWidth={selectedImageWidth}
        currentHeight={selectedImageHeight}
        onResize={handleImageResize}
      />

      {/* Image alt text dialog */}
      <ImageAltDialog
        open={altDialogOpen}
        onOpenChange={setAltDialogOpen}
        currentAlt={selectedImageAlt}
        onSave={handleImageAltSave}
      />

      {/* Image crop dialog */}
      <ImageCropDialog
        open={cropDialogOpen}
        onOpenChange={setCropDialogOpen}
        imageSrc={selectedImageSrc}
        onCropComplete={handleImageCropComplete}
      />
    </div>
  );
}
