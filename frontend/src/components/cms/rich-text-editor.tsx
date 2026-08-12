"use client";

import { EditorContent } from "@tiptap/react";

import { AttachmentDialog } from "@/components/cms/attachment-dialog";
import { EditorToolbar } from "@/components/cms/editor-toolbar";
import { FloatingImageEditor } from "@/components/cms/floating-image-editor";
import { ImageAltDialog } from "@/components/cms/image-alt-dialog";
import { ImageCropDialog } from "@/components/cms/image-crop-dialog";
import { ImageReplaceDialog } from "@/components/cms/image-replace-dialog";
import { ImageResizeDialog } from "@/components/cms/image-resize-dialog";
import { MediaLibraryBrowser } from "@/components/cms/media-library-browser";
import { PdfEmbedDialog } from "@/components/cms/pdf-embed-dialog";
import { CharCounter } from "@/components/cms/rte/char-counter";
import { ColorDialog } from "@/components/cms/rte/color-dialog";
import { HighlightDialog } from "@/components/cms/rte/highlight-dialog";
import {
  ImageInsertDialog,
  type ImageInsertTab,
} from "@/components/cms/rte/image-dialog";
import { LinkDialog } from "@/components/cms/rte/link-dialog";
import { useRichTextEditorController } from "@/components/cms/rte/use-rich-text-editor-controller";
import { YoutubeDialog } from "@/components/cms/rte/youtube-dialog";
import { sanitizeHtml } from "@/lib/sanitize-html";
import { cn } from "@/lib/utils";

import type { AdminMediaFile } from "@/lib/cms-admin-types";

export interface RichTextEditorProps {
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

export function RichTextEditor(props: RichTextEditorProps) {
  const {
    value,
    showPreview = false,
    className,
    minHeight = "200px",
    onInsertFromLibrary,
  } = props;

  const ctl = useRichTextEditorController(props);
  const { editor } = ctl;

  const handleImageInsertTab = (tab: ImageInsertTab) => {
    if (tab === "upload") {
      ctl.setLibraryBrowserType("image");
    } else if (tab === "library") {
      ctl.setLibraryBrowserType("image");
      ctl.setLibraryBrowserOpen(true);
    } else {
      ctl.setLibraryBrowserType("document");
      ctl.setLibraryBrowserOpen(true);
    }
  };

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
        isPreviewActive={ctl.isPreviewActive}
        onPreviewToggle={() => ctl.setIsPreviewActive(!ctl.isPreviewActive)}
        onLinkDialog={ctl.openLinkDialog}
        onImageDialog={() => ctl.setImageDialogOpen(true)}
        onAttachmentDialog={ctl.openAttachmentDialog}
        onInsertTable={ctl.insertTable}
        onYoutubeDialog={() => ctl.setYoutubeDialogOpen(true)}
        onColorDialog={() => ctl.setColorDialogOpen(true)}
        onHighlightDialog={() => ctl.setHighlightDialogOpen(true)}
        onClearFormatting={() => editor.chain().focus().clearNodes().unsetAllMarks().run()}
        onTableAddRowBefore={() => editor.chain().focus().addRowBefore().run()}
        onTableAddRowAfter={() => editor.chain().focus().addRowAfter().run()}
        onTableAddColBefore={() => editor.chain().focus().addColumnBefore().run()}
        onTableAddColAfter={() => editor.chain().focus().addColumnAfter().run()}
        onTableDelete={() => editor.chain().focus().deleteTable().run()}
        onTableToggleHeader={() => editor.chain().focus().toggleHeaderRow().run()}
        onImageEdit={ctl.openImageEditDialog}
        onImageReplace={() => ctl.setReplaceDialogOpen(true)}
        onImageDelete={ctl.handleImageDelete}
        wordCount={ctl.wordCount}
        charCount={ctl.charCount}
      />

      {/* Editor content */}
      <div className="relative">
        {ctl.isPreviewActive ? (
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

      <CharCounter wordCount={ctl.wordCount} charCount={ctl.charCount} />

      {/* Link dialog */}
      <LinkDialog
        open={ctl.linkDialogOpen}
        onOpenChange={ctl.setLinkDialogOpen}
        url={ctl.linkUrl}
        onUrlChange={ctl.setLinkUrl}
        onSubmit={ctl.handleSetLink}
      />

      {/* Image insert dialog */}
      <ImageInsertDialog
        open={ctl.imageDialogOpen}
        onOpenChange={ctl.setImageDialogOpen}
        file={ctl.imageFile}
        onFileChange={ctl.setImageFile}
        alt={ctl.imageAlt}
        onAltChange={ctl.setImageAlt}
        uploading={ctl.uploadingImage}
        onUpload={ctl.handleImageUpload}
        onSelectTab={handleImageInsertTab}
      />

      {/* Media library browser for image/file insertion */}
      <MediaLibraryBrowser
        open={ctl.libraryBrowserOpen}
        onOpenChange={ctl.setLibraryBrowserOpen}
        filterType={ctl.libraryBrowserType}
        onSelect={(file: AdminMediaFile) => {
          if (editor) {
            editor.chain().focus().setImage({ src: file.url, alt: file.alt_text || undefined }).run();
          }
          ctl.setImageDialogOpen(false);
          ctl.setLibraryBrowserOpen(false);
        }}
      />

      {/* Image resize dialog */}
      <ImageResizeDialog
        open={ctl.resizeDialogOpen}
        onOpenChange={ctl.setResizeDialogOpen}
        currentWidth={ctl.selectedImageWidth}
        currentHeight={ctl.selectedImageHeight}
        previewRef={ctl.imgPreviewRef}
        onPreview={ctl.handleImageResizePreview}
        onResize={ctl.handleImageResize}
      />

      {/* Image alt text dialog */}
      <ImageAltDialog
        open={ctl.altDialogOpen}
        onOpenChange={ctl.setAltDialogOpen}
        currentAlt={ctl.selectedImageAlt}
        onSave={ctl.handleImageAltSave}
      />

      {/* Image crop dialog */}
      <ImageCropDialog
        open={ctl.cropDialogOpen}
        onOpenChange={ctl.setCropDialogOpen}
        imageSrc={ctl.selectedImageSrc}
        onCropComplete={ctl.handleImageCropComplete}
      />

      {/* Image replace dialog */}
      <ImageReplaceDialog
        open={ctl.replaceDialogOpen}
        onOpenChange={ctl.setReplaceDialogOpen}
        currentAlt={ctl.selectedImageAlt}
        onReplace={ctl.handleImageReplace}
      />

      {/* YouTube dialog */}
      <YoutubeDialog
        open={ctl.youtubeDialogOpen}
        onOpenChange={ctl.setYoutubeDialogOpen}
        url={ctl.youtubeUrl}
        onUrlChange={ctl.setYoutubeUrl}
        onSubmit={ctl.insertYoutube}
      />

      {/* Text color dialog */}
      <ColorDialog
        open={ctl.colorDialogOpen}
        onOpenChange={ctl.setColorDialogOpen}
        selected={ctl.selectedColor}
        onSelect={ctl.setSelectedColor}
        onApply={ctl.applyTextColor}
        onClear={ctl.clearColor}
      />

      {/* Highlight dialog */}
      <HighlightDialog
        open={ctl.highlightDialogOpen}
        onOpenChange={ctl.setHighlightDialogOpen}
        selected={ctl.selectedHighlight}
        onSelect={ctl.setSelectedHighlight}
        onApply={ctl.applyHighlight}
      />

      {/* Floating image editor bar — appears below selected image */}
      <FloatingImageEditor
        editor={editor}
        onResize={() => ctl.openImageEditDialog("resize")}
        onAltText={() => ctl.openImageEditDialog("alt")}
        onCrop={() => ctl.openImageEditDialog("crop")}
        onReplace={() => ctl.setReplaceDialogOpen(true)}
        onDelete={ctl.handleImageDelete}
      />

      {/* Attachment upload dialog */}
      <AttachmentDialog
        open={ctl.attachmentDialogOpen}
        onOpenChange={ctl.setAttachmentDialogOpen}
        onUpload={ctl.handleAttachmentUpload}
        onInsertFromLibrary={onInsertFromLibrary ?? ctl.handleInsertFromLibrary}
      />

      {/* PDF embed choice dialog */}
      <PdfEmbedDialog
        open={ctl.pdfEmbedDialogOpen}
        onOpenChange={ctl.setPdfEmbedDialogOpen}
        fileUrl={ctl.pendingFileUrl}
        fileName={ctl.pendingFileName}
        onInsertAsLink={ctl.insertAsLink}
        onInsertAsEmbed={ctl.insertAsEmbed}
      />
    </div>
  );
}
