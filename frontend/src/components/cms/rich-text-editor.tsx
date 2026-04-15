"use client";

import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import Color from "@tiptap/extension-color";
import Highlight from "@tiptap/extension-highlight";
import Image from "@tiptap/extension-image";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, NodeSelection } from "@tiptap/pm/state";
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
import CharacterCount from "@tiptap/extension-character-count";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import DOMPurify from "dompurify";
import { createLowlight } from "lowlight";
import css from "highlight.js/lib/languages/css";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import php from "highlight.js/lib/languages/php";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import { useCallback, useState } from "react";
import { ImageResize } from "tiptap-extension-resize-image";

import { EditorToolbar } from "@/components/cms/editor-toolbar";
import { MsOfficeCleanup } from "@/components/cms/extensions/ms-office-cleanup";
import { ImageAltDialog } from "@/components/cms/image-alt-dialog";
import { ImageCropDialog } from "@/components/cms/image-crop-dialog";
import { ImageResizeDialog } from "@/components/cms/image-resize-dialog";
import { ImageReplaceDialog } from "@/components/cms/image-replace-dialog";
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

const lowlight = createLowlight();
lowlight.register("javascript", javascript);
lowlight.register("typescript", typescript);
lowlight.register("css", css);
lowlight.register("html", xml);
lowlight.register("xml", xml);
lowlight.register("sql", sql);
lowlight.register("json", json);
lowlight.register("php", php);

const IMAGE_SELECTION_PLUGIN_KEY = new PluginKey("imageSelection");

/**
 * ProseMirror plugin that converts clicks on image nodes into NodeSelections.
 * This is necessary because the default behaviour creates a TextSelection
 * immediately after the image node, which hides the toolbar's image controls.
 */
const ImageSelectionPlugin = Extension.create({
  name: "imageSelection",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: IMAGE_SELECTION_PLUGIN_KEY,
        props: {
          handleClick(_view, pos) {
            const { doc } = _view.state;
            const $pos = doc.resolve(pos);
            const node = $pos.node();
            if (node.type.name === "image") {
              // If the image has no width/height set (common for images loaded from saved HTML),
              // ImageResize won't show handles — we need to set a NodeSelection ourselves so the
              // toolbar controls appear. Return true to claim the click (ImageResize won't run).
              // If width/height exist, return false and let ImageResize handle it normally.
              const { width, height } = node.attrs as { width?: number; height?: number };
              if (!width && !height) {
                _view.dispatch(
                  _view.state.tr.setSelection(NodeSelection.create(doc, pos)),
                );
                return true;
              }
              return false;
            }
            if ($pos.parent.type.name === "image") {
              const { width, height } = $pos.parent.attrs as { width?: number; height?: number };
              if (!width && !height) {
                _view.dispatch(
                  _view.state.tr.setSelection(NodeSelection.create(doc, $pos.before())),
                );
                return true;
              }
              return false;
            }
            return false;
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
      ImageSelectionPlugin,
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

  const handleImageReplace = useCallback(
    async (file: File, alt: string) => {
      if (!editor || !onImageUpload) return;
      try {
        const url = await onImageUpload(file);
        const attrs = getSelectedImageAttrs();
        editor
          .chain()
          .focus()
          .setImage({
            src: url,
            alt: alt || undefined,
            width: attrs?.width || undefined,
            height: attrs?.height || undefined,
          })
          .run();
      } catch {
        // Parent handles errors
      }
      setReplaceDialogOpen(false);
    },
    [editor, onImageUpload, getSelectedImageAttrs]
  );

  const handleImageDelete = useCallback(() => {
    if (!editor) return;
    if (!window.confirm("Hapus gambar ini?")) return;
    editor.chain().focus().deleteSelection().run();
  }, [editor]);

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
    </div>
  );
}
