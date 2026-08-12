"use client";

import { useEditor } from "@tiptap/react";
import { useCallback, useRef, useState } from "react";

import { resolveAdminAssetUrl } from "@/lib/cms-admin-client";


import { createEditorExtensions } from "./config";

import type { RichTextEditorProps } from "@/components/cms/rich-text-editor";
import type { AdminMediaFile } from "@/lib/cms-admin-types";

/**
 * Owns the Tiptap editor instance, all dialog/UI state, and every action
 * handler for the rich-text editor. Extracted from the original monolithic
 * component so the view layer is a thin composition.
 *
 * Behavior is identical to the previous inline implementation; only the
 * location of the logic changed.
 */
export function useRichTextEditorController({
  value,
  onChange,
  placeholder = "Tulis konten di sini...",
  minHeight = "200px",
  onImageUpload,
  onAttachmentUpload,
  postId,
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
    extensions: createEditorExtensions(placeholder),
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

  return {
    editor,
    // link
    linkDialogOpen,
    setLinkDialogOpen,
    linkUrl,
    setLinkUrl,
    handleSetLink,
    openLinkDialog,
    // preview / toolbar helpers
    isPreviewActive,
    setIsPreviewActive,
    insertTable,
    // youtube
    youtubeDialogOpen,
    setYoutubeDialogOpen,
    youtubeUrl,
    setYoutubeUrl,
    insertYoutube,
    // color
    colorDialogOpen,
    setColorDialogOpen,
    selectedColor,
    setSelectedColor,
    applyTextColor,
    clearColor,
    // highlight
    highlightDialogOpen,
    setHighlightDialogOpen,
    selectedHighlight,
    setSelectedHighlight,
    applyHighlight,
    // image insert
    imageDialogOpen,
    setImageDialogOpen,
    imageFile,
    setImageFile,
    imageAlt,
    setImageAlt,
    uploadingImage,
    handleImageUpload,
    setLibraryBrowserType,
    setLibraryBrowserOpen,
    // media library
    libraryBrowserOpen,
    libraryBrowserType,
    // image editing
    resizeDialogOpen,
    setResizeDialogOpen,
    altDialogOpen,
    setAltDialogOpen,
    cropDialogOpen,
    setCropDialogOpen,
    replaceDialogOpen,
    setReplaceDialogOpen,
    selectedImageSrc,
    selectedImageAlt,
    selectedImageWidth,
    selectedImageHeight,
    imgPreviewRef,
    openImageEditDialog,
    handleImageResize,
    handleImageResizePreview,
    handleImageAltSave,
    handleImageCropComplete,
    handleImageReplace,
    handleImageDelete,
    // counts
    charCount,
    wordCount,
    // attachments / pdf
    attachmentDialogOpen,
    setAttachmentDialogOpen,
    pdfEmbedDialogOpen,
    setPdfEmbedDialogOpen,
    pendingFileUrl,
    pendingFileName,
    openAttachmentDialog,
    handleAttachmentUpload,
    insertAsLink,
    handleInsertFromLibrary,
    insertAsEmbed,
  };
}

export type RichTextEditorController = ReturnType<typeof useRichTextEditorController>;
