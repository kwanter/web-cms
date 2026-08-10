"use client";

import { Extension } from "@tiptap/core";
import CharacterCount from "@tiptap/extension-character-count";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import Color from "@tiptap/extension-color";
import Highlight from "@tiptap/extension-highlight";
import Image from "@tiptap/extension-image";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import { Table } from "@tiptap/extension-table";
import { TableCell } from "@tiptap/extension-table-cell";
import { TableHeader } from "@tiptap/extension-table-header";
import { TableRow } from "@tiptap/extension-table-row";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import Typography from "@tiptap/extension-typography";
import Underline from "@tiptap/extension-underline";
import Youtube from "@tiptap/extension-youtube";
import { Plugin, NodeSelection } from "@tiptap/pm/state";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import css from "highlight.js/lib/languages/css";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import php from "highlight.js/lib/languages/php";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import { createLowlight } from "lowlight";
import { useCallback, useState, useRef } from "react";
import { ImageResize } from "tiptap-extension-resize-image";

import { AttachmentDialog } from "@/components/cms/attachment-dialog";
import { EditorToolbar } from "@/components/cms/editor-toolbar";
import { IframeExtension } from "@/components/cms/extensions/iframe";
import { MsOfficeCleanup } from "@/components/cms/extensions/ms-office-cleanup";
import { FloatingImageEditor } from "@/components/cms/floating-image-editor";
import { ImageAltDialog } from "@/components/cms/image-alt-dialog";
import { ImageCropDialog } from "@/components/cms/image-crop-dialog";
import { ImageReplaceDialog } from "@/components/cms/image-replace-dialog";
import { ImageResizeDialog } from "@/components/cms/image-resize-dialog";
import { MediaLibraryBrowser } from "@/components/cms/media-library-browser";
import { PdfEmbedDialog } from "@/components/cms/pdf-embed-dialog";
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
import { resolveAdminAssetUrl } from "@/lib/cms-admin-client";
import { sanitizeHtml } from "@/lib/sanitize-html";
import { cn } from "@/lib/utils";

import type { AdminMediaFile } from "@/lib/cms-admin-types";


const lowlight = createLowlight();
lowlight.register("javascript", javascript);
lowlight.register("typescript", typescript);
lowlight.register("css", css);
lowlight.register("html", xml);
lowlight.register("xml", xml);
lowlight.register("sql", sql);
lowlight.register("json", json);
lowlight.register("php", php);

// Allow <iframe> for PDF embed viewer in the editor content
// Note: Do NOT add sandbox attribute — Chrome blocks its built-in PDF viewer
// in sandboxed iframes, even with allow-scripts allow-same-origin.
// The IframeExtension controls iframe support in the editor.


/**
 * Tiptap extension that converts clicks on image nodes into NodeSelections.
 * Uses mousedown (not mouseup) so the NodeSelection is set before ProseMirror's
 * default click handling creates a TextSelection. posAtCoords reliably maps the
 * click coordinates to a document position for both inline and block images.
 */

const ImageNodeSelection = Extension.create({
  name: "imageNodeSelection",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handleDOMEvents: {
            mousedown(view, event) {
              // Only handle left-click (button 0)
              if (event.button !== 0) return false;

              const coords = { left: event.clientX, top: event.clientY };
              const resolved = view.posAtCoords(coords);
              if (!resolved) return false;

              const $pos = view.state.doc.resolve(resolved.pos);
              const node = $pos.node();

              // Direct hit on an image node
              if (node.type.name === "image") {
                const sel = NodeSelection.create(view.state.doc, resolved.pos);
                if (!view.state.selection.eq(sel)) {
                  view.dispatch(view.state.tr.setSelection(sel));
                }
                return false;
              }

              // Cursor landed inside an image node (e.g. click on the closing edge)
              if ($pos.parent.type.name === "image") {
                const sel = NodeSelection.create(view.state.doc, $pos.before());
                if (!view.state.selection.eq(sel)) {
                  view.dispatch(view.state.tr.setSelection(sel));
                }
                return false;
              }

              return false;
            },
          },
        },
      }),
    ];
  },
});

const TEXT_COLORS = [
  "#000000", "#FFFFFF", "#E53935", "#D81B60", "#8E24AA", "#5E35B1",
  "#3949AB", "#1E88E5", "#039BE5", "#00ACC1", "#00897B", "#43A047",
  "#7CB342", "#C0CA33", "#FDD835", "#FFB300", "#FB8C00", "#F4511E",
  "#6D4C41", "#546E7A",
];

const HIGHLIGHT_COLORS = [
  "#FFFF00", "#FFEB3B", "#FFF59D", "#FF9800", "#FF5722", "#F44336",
  "#E91E63", "#9C27B0", "#673AB7", "#3F51B5", "#2196F3", "#03A9F4",
  "#00BCD4", "#009688", "#4CAF50", "#8BC34A", "#CDDC39", "#FFC107", "#FF9800",
];

interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  minHeight?: string;
  showPreview?: boolean;
  onImageUpload?: (file: File) => Promise<string>;
  /**
   * Called with the file — parent uploads via adminUploadPostMedia() when
   * postId is provided (tracked for cleanup), or adminUploadAttachment() for
   * unsaved posts (no cleanup tracking until first save).
   */
  onAttachmentUpload?: (file: File, postId?: number) => Promise<string>;
  /** Post ID for tracked inline attachment uploads (enables backend cleanup). */
  postId?: number;
  /** Page ID for tracked inline attachment uploads on pages. */
  pagePostId?: number;
  /** Insert a pre-uploaded file from library. Passes full AdminMediaFile so caller can detect PDF and offer viewer option. */
  onInsertFromLibrary?: (file: AdminMediaFile) => void;
}

export function RichTextEditor({
  value,
  onChange,
  placeholder = "Tulis konten di sini...",
  className,
  minHeight = "200px",
  showPreview = false,
  onImageUpload,
  onAttachmentUpload,
  postId,
  pagePostId,
  onInsertFromLibrary,
}: RichTextEditorProps) {
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [isPreviewActive, setIsPreviewActive] = useState(false);
  const [imageDialogOpen, setImageDialogOpen] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageAlt, setImageAlt] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);

  // Character count
  const [charCount, setCharCount] = useState(0);
  const [wordCount, setWordCount] = useState(0);

  // YouTube dialog
  const [youtubeDialogOpen, setYoutubeDialogOpen] = useState(false);
  const [youtubeUrl, setYoutubeUrl] = useState("");

  // Color dialogs
  const [colorDialogOpen, setColorDialogOpen] = useState(false);
  const [highlightDialogOpen, setHighlightDialogOpen] = useState(false);
  const [selectedColor, setSelectedColor] = useState("#000000");
  const [selectedHighlight, setSelectedHighlight] = useState("#FFFF00");

  // Image editing state
  const [resizeDialogOpen, setResizeDialogOpen] = useState(false);
  const [altDialogOpen, setAltDialogOpen] = useState(false);
  const [cropDialogOpen, setCropDialogOpen] = useState(false);
  const [replaceDialogOpen, setReplaceDialogOpen] = useState(false);
  const [selectedImageSrc, setSelectedImageSrc] = useState("");
  const [selectedImageAlt, setSelectedImageAlt] = useState("");
  const [selectedImageWidth, setSelectedImageWidth] = useState(0);
  const [selectedImageHeight, setSelectedImageHeight] = useState(0);
  /** Ref to the <img> DOM element — populated when resize dialog opens so the
   *  dialog can directly mutate it for zero-lag live preview. */
  const imgPreviewRef = useRef<HTMLImageElement | null>(null);

  const [libraryBrowserOpen, setLibraryBrowserOpen] = useState(false);
  const [libraryBrowserType, setLibraryBrowserType] = useState<"image" | "video" | "document">("image");

  // Attachment state
  const [attachmentDialogOpen, setAttachmentDialogOpen] = useState(false);
  const [pdfEmbedDialogOpen, setPdfEmbedDialogOpen] = useState(false);
  const [pendingFileUrl, setPendingFileUrl] = useState("");
  const [pendingFileName, setPendingFileName] = useState("");

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        codeBlock: false,
      }),
      Placeholder.configure({ placeholder }),
      Link.configure({
        openOnClick: false,
        // AUD-47: restrict link schemes — javascript:/data: hrefs are author
        // self-XSS and are stripped at render anyway.
        protocols: ["http", "https", "mailto", "tel"],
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
      Typography,
      Highlight.configure({ multicolor: true }),
      TextStyle,
      Color,
      Subscript,
      Superscript,
      TaskList,
      TaskItem.configure({ nested: true }),
      Table.configure({ resizable: true }),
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
      MsOfficeCleanup,
      IframeExtension,
      ImageNodeSelection,
    ],
    content: value || "",
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getHTML());
      if (ed.storage.characterCount) {
        setCharCount(ed.storage.characterCount.characters());
        setWordCount(ed.storage.characterCount.words());
      }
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

  const insertYoutube = useCallback(() => {
    if (!editor || !youtubeUrl) return;
    const isYoutube = /youtube\.com|youtu\.be/.test(youtubeUrl);
    if (!isYoutube) {
      alert("Hanya tautan YouTube yang didukung");
      return;
    }
    editor.chain().focus().setYoutubeVideo({ src: youtubeUrl }).run();
    setYoutubeDialogOpen(false);
    setYoutubeUrl("");
  }, [editor, youtubeUrl]);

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

  /**
   * Reads the currently selected image's attributes.
   * Uses editor.getAttributes() which reads directly from the NodeSelection's
   * stored attrs — reliable even when the document cursor position is ambiguous.
   */
  const getSelectedImageAttrs = useCallback(() => {
    if (!editor) return null;
    if (!editor.isActive("image")) return null;
    const attrs = editor.getAttributes("image");
    if (!attrs.src) return null;
    return {
      src: attrs.src || "",
      alt: attrs.alt || "",
      width: attrs.width || 0,
      height: attrs.height || 0,
    };
  }, [editor]);

  const openImageEditDialog = useCallback(
    (dialog: "resize" | "alt" | "crop") => {
      if (!editor) return;
      const attrs = getSelectedImageAttrs();
      if (!attrs) return;
      setSelectedImageSrc(attrs.src);
      setSelectedImageAlt(attrs.alt);
      setSelectedImageWidth(attrs.width);
      setSelectedImageHeight(attrs.height);

      // Capture the <img> DOM element so the resize dialog can directly mutate
      // it for zero-lag live preview without touching ProseMirror transactions.
      if (dialog === "resize") {
        const { from } = editor.state.selection;
        const nodeDom = editor.view.nodeDOM(from);
        // The image is wrapped by ImageResize's NodeView container — find the <img> inside
        imgPreviewRef.current = nodeDom instanceof HTMLElement
          ? (nodeDom.querySelector("img") ?? nodeDom as HTMLImageElement)
          : (nodeDom as HTMLImageElement | null);
        setResizeDialogOpen(true);
      } else if (dialog === "alt") {
        setAltDialogOpen(true);
      } else {
        setCropDialogOpen(true);
      }
    },
    [editor, getSelectedImageAttrs]
  );

  const handleImageResize = useCallback(
    (width: number, height: number) => {
      if (!editor || !editor.isActive("image")) return;
      const ed = editor;
      const currentAttrs = ed.getAttributes("image");
      // Read src/alt BEFORE the setTimeout so they're captured at the right moment
      // (before the user modified them in the dialog, but after the dialog opened).
      // Width/height come directly from the dialog input parameters.
      const src = (currentAttrs.src as string) || "";
      const alt = (currentAttrs.alt as string) || "";
      // Defer the editor command so React's re-render (from setResizeDialogOpen)
      // doesn't interrupt ProseMirror's DOM commit.
      setTimeout(() => {
        ed.chain().setImage({ src, alt, width, height }).run();
        setResizeDialogOpen(false);
      }, 0);
    },
    [editor]
  );

  /**
   * Live preview: updates the image size in real-time as the user types.
   * Captures the NodeSelection position before setImage, then restores it
   * afterward so the selection is never lost and keystrokes keep flowing.
   */
  const handleImageResizePreview = useCallback(
    (width: number, height: number) => {
      if (!editor || !editor.isActive("image")) return;
      const pos = editor.state.selection.from;
      const attrs = editor.getAttributes("image");
      const src = (attrs.src as string) || "";
      const alt = (attrs.alt as string) || "";
      editor.chain().setImage({ src, alt, width, height }).run();
      // Restore NodeSelection immediately after so the image stays selected
      editor.chain().setNodeSelection(pos).run();
    },
    [editor]
  );

  const handleImageAltSave = useCallback(
    (alt: string) => {
      if (!editor) return;
      // Use selectedImageWidth/Height captured when alt dialog opened, not editor.getAttributes() at save time
      // (dialog focus/selection may have shifted, making getAttributes() return wrong values)
      editor
        .chain()
        .focus()
        .setImage({
          src: selectedImageSrc || editor.getAttributes("image").src || "",
          alt: alt || undefined,
          width: selectedImageWidth || editor.getAttributes("image").width,
          height: selectedImageHeight || editor.getAttributes("image").height,
        })
        .run();
      setAltDialogOpen(false);
    },
    [editor, selectedImageSrc, selectedImageAlt, selectedImageWidth, selectedImageHeight]
  );

  const handleImageCropComplete = useCallback(
    async (file: File) => {
      if (!editor || !onImageUpload) return;
      try {
        const url = await onImageUpload(file);
        editor
          .chain()
          .focus()
          .setImage({
            src: url,
            alt: selectedImageAlt || undefined,
            width: selectedImageWidth || undefined,
            height: selectedImageHeight || undefined,
          })
          .run();
      } catch {
        // Parent handles errors
      }
      setCropDialogOpen(false);
    },
    [editor, onImageUpload]
  );

  const handleImageReplace = useCallback(
    async (file: File, alt: string) => {
      if (!editor || !onImageUpload) return;
      try {
        const url = await onImageUpload(file);
        const attrs = editor.isActive("image") ? editor.getAttributes("image") : {};
        editor
          .chain()
          .focus()
          .setImage({
            src: url,
            alt: alt || undefined,
            width: attrs.width || undefined,
            height: attrs.height || undefined,
          })
          .run();
      } catch {
        // Parent handles errors
      }
      setReplaceDialogOpen(false);
    },
    [editor, onImageUpload]
  );

  const handleImageDelete = useCallback(() => {
    if (!editor) return;
    if (!window.confirm("Hapus gambar ini?")) return;
    editor.chain().focus().deleteSelection().run();
  }, [editor]);

  const openAttachmentDialog = useCallback(() => {
    if (!editor) return;
    setAttachmentDialogOpen(true);
  }, [editor]);

  const handleAttachmentUpload = useCallback(
    async (file: File, title: string) => {
      if (!editor || !onAttachmentUpload) return;
      // Pass postId so parent can use adminUploadPostMedia() (tracked for cleanup)
      // or adminUploadAttachment() (fallback for unsaved posts)
      const url = await onAttachmentUpload(file, postId);
      setPendingFileUrl(url);
      setPendingFileName(title || file.name);
      setAttachmentDialogOpen(false);
      if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
        setPdfEmbedDialogOpen(true);
      } else {
        editor.chain().focus().insertContent({
          type: "text",
          marks: [{ type: "link", attrs: { href: url } }],
          text: title || file.name,
        }).run();
      }
    },
    [editor, onAttachmentUpload, postId]
  );

  const insertAsLink = useCallback(() => {
    if (!editor) return;
    editor.chain().focus().insertContent({
      type: "text",
      marks: [{ type: "link", attrs: { href: pendingFileUrl } }],
      text: pendingFileName,
    }).run();
    setPendingFileUrl("");
    setPendingFileName("");
  }, [editor, pendingFileUrl, pendingFileName]);

  const handleInsertFromLibrary = useCallback(
    (file: AdminMediaFile) => {
      if (!editor) return;
      // Resolve relative URL (e.g. /storage/media_files/xxx.pdf) to absolute
      // so iframe src and link href work from the Next.js frontend (port 3000)
      const fileUrl = resolveAdminAssetUrl(file.url) ?? file.url;
      // PDF from library: open the embed/link choice dialog
      if (file.mime_type === "application/pdf") {
        setPendingFileUrl(fileUrl);
        setPendingFileName(file.original_name);
        setAttachmentDialogOpen(false);
        setPdfEmbedDialogOpen(true);
        return;
      }
      // Non-PDF: insert as link directly
      editor.chain().focus().insertContent({
        type: "text",
        marks: [{ type: "link", attrs: { href: fileUrl } }],
        text: file.original_name,
      }).run();
    },
    [editor]
  );

  const insertAsEmbed = useCallback(() => {
    if (!editor) return;
    editor.chain().focus().insertContent({
      type: "iframe",
      attrs: {
        src: pendingFileUrl,
        width: "100%",
        height: "600",
        style: "display:block;border:none;",
        title: pendingFileName,
      },
    }).run();
    setPendingFileUrl("");
    setPendingFileName("");
  }, [editor, pendingFileUrl, pendingFileName]);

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
        onAttachmentDialog={openAttachmentDialog}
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
        onImageReplace={() => setReplaceDialogOpen(true)}
        onImageDelete={handleImageDelete}
        wordCount={wordCount}
        charCount={charCount}
      />

      {/* Editor content */}
      <div className="relative">
        {isPreviewActive ? (
          <div className="p-4 overflow-auto" style={{ minHeight }}>
            {editor?.getHTML() || value ? (
              <div
                className="prose prose-sm sm:prose-base dark:prose-invert max-w-none"
                dangerouslySetInnerHTML={{
                  __html: sanitizeHtml(editor?.getHTML() ?? value),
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
          {/* Tab switcher */}
          <div className="flex border-b">
            <button
              type="button"
              onClick={() => { setLibraryBrowserType("image"); }}
              className="flex-1 py-2 text-sm font-medium border-b-2 border-transparent hover:bg-muted/50 transition-colors"
            >
              Unggah
            </button>
            <button
              type="button"
              onClick={() => { setLibraryBrowserType("image"); setLibraryBrowserOpen(true); }}
              className="flex-1 py-2 text-sm font-medium border-b-2 border-transparent hover:bg-muted/50 transition-colors"
            >
              Perpustakaan
            </button>
            <button
              type="button"
              onClick={() => { setLibraryBrowserType("document"); setLibraryBrowserOpen(true); }}
              className="flex-1 py-2 text-sm font-medium border-b-2 border-transparent hover:bg-muted/50 transition-colors"
            >
              Berkas
            </button>
          </div>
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

      {/* Media library browser for image/file insertion */}
      <MediaLibraryBrowser
        open={libraryBrowserOpen}
        onOpenChange={setLibraryBrowserOpen}
        filterType={libraryBrowserType}
        onSelect={(file: AdminMediaFile) => {
          if (editor) {
            editor.chain().focus().setImage({ src: file.url, alt: file.alt_text || undefined }).run();
          }
          setImageDialogOpen(false);
          setLibraryBrowserOpen(false);
        }}
      />

      {/* Image resize dialog */}
      <ImageResizeDialog
        open={resizeDialogOpen}
        onOpenChange={setResizeDialogOpen}
        currentWidth={selectedImageWidth}
        currentHeight={selectedImageHeight}
        previewRef={imgPreviewRef}
        onPreview={handleImageResizePreview}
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

      {/* Image replace dialog */}
      <ImageReplaceDialog
        open={replaceDialogOpen}
        onOpenChange={setReplaceDialogOpen}
        currentAlt={selectedImageAlt}
        onReplace={handleImageReplace}
      />

      {/* Character count footer */}
      <div className="flex items-center justify-between px-4 py-2 border-t text-xs text-muted-foreground">
        <span>{wordCount.toLocaleString("id-ID")} kata | {charCount.toLocaleString("id-ID")} karakter</span>
        <span>
          {wordCount > 0
            ? `${Math.ceil(wordCount / 200)} menit baca`
            : ""}
        </span>
      </div>

      {/* YouTube dialog */}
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

      {/* Text color dialog */}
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
                  className={cn(
                    "w-8 h-8 rounded border-2 transition-colors",
                    selectedColor === c ? "border-foreground" : "border-border hover:border-foreground"
                  )}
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

      {/* Highlight dialog */}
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
                  className={cn(
                    "w-8 h-8 rounded border-2 transition-colors",
                    selectedHighlight === c ? "border-foreground" : "border-border hover:border-foreground"
                  )}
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
      {/* Floating image editor bar — appears below selected image */}
      <FloatingImageEditor
        editor={editor}
        onResize={() => openImageEditDialog("resize")}
        onAltText={() => openImageEditDialog("alt")}
        onCrop={() => openImageEditDialog("crop")}
        onReplace={() => setReplaceDialogOpen(true)}
        onDelete={handleImageDelete}
      />

      {/* Attachment upload dialog */}
      <AttachmentDialog
        open={attachmentDialogOpen}
        onOpenChange={setAttachmentDialogOpen}
        onUpload={handleAttachmentUpload}
        onInsertFromLibrary={onInsertFromLibrary ?? handleInsertFromLibrary}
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
    </div>
  );
}
