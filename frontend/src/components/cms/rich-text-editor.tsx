"use client";

import Image from "@tiptap/extension-image";
import Link from "@tiptap/extension-link";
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
import { useCallback, useState } from "react";
import { ImageResize } from "tiptap-extension-resize-image";

import { EditorToolbar } from "@/components/cms/editor-toolbar";
import { ImageAltDialog } from "@/components/cms/image-alt-dialog";
import { ImageCropDialog } from "@/components/cms/image-crop-dialog";
import { ImageResizeDialog } from "@/components/cms/image-resize-dialog";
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
import { cn } from "@/lib/utils";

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
      <EditorToolbar
        editor={editor}
        showPreview={showPreview}
        isPreviewActive={isPreviewActive}
        onPreviewToggle={() => setIsPreviewActive(!isPreviewActive)}
        onLinkDialog={openLinkDialog}
        onImageDialog={() => setImageDialogOpen(true)}
        onInsertTable={insertTable}
        onImageEdit={openImageEditDialog}
      />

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
