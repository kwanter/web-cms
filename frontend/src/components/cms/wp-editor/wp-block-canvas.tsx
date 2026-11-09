"use client";

import { Extension, nodePasteRule } from "@tiptap/core";
import FontFamily from "@tiptap/extension-font-family";
import BaseImage from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import { Table } from "@tiptap/extension-table";
import { TableCell } from "@tiptap/extension-table-cell";
import { TableHeader } from "@tiptap/extension-table-header";
import { TableRow } from "@tiptap/extension-table-row";
import TextAlign from "@tiptap/extension-text-align";
import { FontSize, TextStyle } from "@tiptap/extension-text-style";
import Youtube from "@tiptap/extension-youtube";
import { EditorContent, ReactNodeViewRenderer, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";

import { normalizeImagePatch } from "@/components/cms/wp-editor/image-attrs";
import { WpAttachmentChip } from "@/components/cms/wp-editor/wp-attachment-chip";
import { insertAttachmentAfterActiveBlock } from "@/components/cms/wp-editor/wp-attachment-insert";
import { WpAttachmentInsertDialog } from "@/components/cms/wp-editor/wp-attachment-insert-dialog";
import { WpAttachmentNode } from "@/components/cms/wp-editor/wp-attachment-node";
import { moveWpBlock, wpMoveShortcuts } from "@/components/cms/wp-editor/wp-block-move";
import { getLiveEditorState } from "@/components/cms/wp-editor/wp-editor-state";
import { WpGalleryInsertDialog } from "@/components/cms/wp-editor/wp-gallery-insert-dialog";
import { buildGalleryNodeJson, getActiveGalleryRange, getGalleryImages, WpGallery, WpGalleryCaption, WpGalleryItem } from "@/components/cms/wp-editor/wp-gallery-node";
import { WpInlineToolbar } from "@/components/cms/wp-editor/wp-inline-toolbar";
import { WpMediaInsertDialog } from "@/components/cms/wp-editor/wp-media-insert-dialog";
import { WpSlashInserter } from "@/components/cms/wp-editor/wp-slash-inserter";
import { WpTabs, WpTabPanel, WpTabsInvariants } from "@/components/cms/wp-editor/wp-tabs-node";
import { WpTabPanelView } from "@/components/cms/wp-editor/wp-tabs-node-view";
import { canonicalYoutubeEmbedSrc } from "@/components/cms/wp-editor/youtube-embed";
import { buildImageStyle, mergeImageStyle, omitImageStyleProperty } from "@/lib/image-style";

import type { WpAttachmentChipContext } from "@/components/cms/wp-editor/wp-attachment-chip";
import type { WpImageAttrs, WpLiveEditorState } from "@/components/cms/wp-editor/wp-editor-state";
import type { WpContentType } from "@/components/cms/wp-editor/wp-editor-types";
import type { WpGalleryImage } from "@/components/cms/wp-editor/wp-gallery-insert-dialog";
import type { WpToolbarHeadingLevel } from "@/components/cms/wp-editor/wp-inline-toolbar-state";
import type { WpImageInsertValue } from "@/components/cms/wp-editor/wp-media-insert-dialog";
import type { WpAttachmentInsertValue } from "@/lib/attachment";
import type { Attributes } from "@tiptap/core";
import type { Editor } from "@tiptap/react";
import type { Ref } from "react";

export type WpBlockCanvasHandle = {
  editor: Editor | null;
  focus: () => void;
  focusBlock: (pos: number, type?: string) => void;
  updateImage: (attrs: WpImageAttrs) => void;
  deleteSelectionOrBlock: (pos?: number) => void;
  moveBlock: (direction: "up" | "down", pos?: number) => boolean;
  replaceSelectedImage: (value: WpImageInsertValue) => void;
  openReplaceImageDialog: () => void;
  setTextAlign: (align: "left" | "center" | "right" | "justify") => void;
  setHeadingLevel: (level: WpToolbarHeadingLevel) => void;
  /** Tri-state pdf embed override on a wpAttachment block (spec §3.3 REQ-009). */
  setPdfEmbedOverride: (pos: number, value: "inherit" | "viewer" | "card") => void;
  /** Insert a Tabs block (spec-feature-editor-tabs-block REQ-002). */
  insertTabsBlock: () => void;
};

function tableCellBackgroundAttributes() {
  return {
    backgroundColor: {
      default: null,
      parseHTML: (element: HTMLElement) => element.style.backgroundColor || element.getAttribute("data-background-color"),
      renderHTML: (attributes: { backgroundColor?: string | null }) => {
        if (!attributes.backgroundColor) return {};

        return { style: `background-color: ${attributes.backgroundColor}` };
      },
    },
  };
}

const WpTableCell = TableCell.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...tableCellBackgroundAttributes(),
    };
  },
});

const WpTableHeader = TableHeader.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...tableCellBackgroundAttributes(),
    };
  },
});

// Alt-Shift-ArrowUp/Down: move the current top-level block up/down (wp-block-move).
const WpMoveBlockShortcuts = Extension.create({
  name: "wpMoveBlockShortcuts",
  addKeyboardShortcuts() {
    return wpMoveShortcuts;
  },
});

// Carries the wp-table--* border/stripes variant classes (wp-table-tools);
// class survives sanitize-html on publish, so styles round-trip.
const WpTable = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      tableClass: {
        default: null,
        parseHTML: (element) => element.getAttribute("class"),
        renderHTML: (attributes: { tableClass?: string | null }) =>
          attributes.tableClass ? { class: attributes.tableClass } : {},
      },
    };
  },
});

// Mirrors the upstream URL pattern; canonicalYoutubeEmbedSrc enforces app hosts.
const YOUTUBE_URL_REGEX_GLOBAL = /^((?:https?:)?\/\/)?((?:www|m|music)\.)?((?:youtube\.com|youtu\.be|youtube-nocookie\.com))(\/(?:[\w-]+\?v=|embed\/|v\/)?)([\w-]+)(\S+)?$/g;

const WpYoutube = Youtube.extend({
  addAttributes() {
    const attributes: Attributes = this.parent?.() ?? {};

    return {
      ...attributes,
      src: {
        ...attributes.src,
        renderHTML: (nodeAttributes) => {
          const startAt = typeof nodeAttributes.start === "number" ? nodeAttributes.start : 0;
          const src = canonicalYoutubeEmbedSrc(nodeAttributes.src, startAt);
          return src ? { src } : {};
        },
      },
    };
  },
  addCommands() {
    const commands = this.parent?.() ?? {};

    return {
      ...commands,
      setYoutubeVideo: (options) => ({ commands }) => {
        const src = canonicalYoutubeEmbedSrc(options.src, options.start ?? 0);
        if (!src) return false;
        return commands.insertContent({ type: this.name, attrs: { ...options, src } });
      },
    };
  },
  addPasteRules() {
    return [
      nodePasteRule({
        find: YOUTUBE_URL_REGEX_GLOBAL,
        type: this.type,
        getAttributes: (match) => {
          const src = canonicalYoutubeEmbedSrc(match.input);
          return src ? { src } : false;
        },
      }),
    ];
  },
  parseHTML() {
    const getYoutubeAttrs = (element: HTMLElement) => {
      const src = element.getAttribute("src") ?? undefined;
      return canonicalYoutubeEmbedSrc(src) ? null : false;
    };

    return [
      {
        tag: "div[data-youtube-video] iframe",
        getAttrs: getYoutubeAttrs,
      },
      {
        tag: "iframe[src]",
        getAttrs: getYoutubeAttrs,
      },
    ];
  },
});

const WpImage = BaseImage.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      title: {
        default: null,
        parseHTML: (element) => element.getAttribute("title"),
        renderHTML: (attributes) => attributes.title ? { title: attributes.title } : {},
      },
      width: {
        default: null,
        parseHTML: (element) => element.getAttribute("width") || element.style.width || null,
        renderHTML: (attributes) => attributes.width ? { width: attributes.width } : {},
      },
      height: {
        default: null,
        parseHTML: (element) => element.getAttribute("height") || element.style.height || null,
        renderHTML: (attributes) => attributes.height ? { height: attributes.height } : {},
      },
      class: {
        default: "alignnone",
        parseHTML: (element) => element.getAttribute("class") || "alignnone",
        renderHTML: (attributes) => attributes.class ? { class: attributes.class } : {},
      },
      href: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-href"),
        renderHTML: (attributes) => attributes.href ? { "data-href": attributes.href } : {},
      },
      target: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-target"),
        renderHTML: (attributes) => attributes.target ? { "data-target": attributes.target } : {},
      },
      rel: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-rel"),
        renderHTML: (attributes) => attributes.rel ? { "data-rel": attributes.rel } : {},
      },
      caption: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-caption"),
        renderHTML: (attributes) => attributes.caption ? { "data-caption": attributes.caption } : {},
      },
      aspectRatio: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-aspect-ratio"),
        renderHTML: (attributes) => attributes.aspectRatio ? { "data-aspect-ratio": attributes.aspectRatio } : {},
      },
      objectFit: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-object-fit"),
        renderHTML: (attributes) => attributes.objectFit ? { "data-object-fit": attributes.objectFit } : {},
      },
      objectPosition: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-object-position"),
        renderHTML: (attributes) => attributes.objectPosition ? { "data-object-position": attributes.objectPosition } : {},
      },
      borderRadius: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-border-radius"),
        renderHTML: (attributes) => attributes.borderRadius ? { "data-border-radius": attributes.borderRadius } : {},
      },
      // The backend purifier drops aspect-ratio/object-fit/object-position/
      // border-radius from an inline style, so the data-* attributes above are
      // the stored source of truth. Declaring `style` keeps the canvas
      // WYSIWYG: it parses the surviving inline style, falls back to the
      // data-* metadata, and re-renders both.
      style: {
        default: null,
        parseHTML: (element) => element.getAttribute("style")
          || buildImageStyle({
            aspectRatio: element.getAttribute("data-aspect-ratio"),
            objectFit: element.getAttribute("data-object-fit"),
            objectPosition: element.getAttribute("data-object-position"),
            borderRadius: element.getAttribute("data-border-radius"),
          })
          || null,
        renderHTML: (attributes) => {
          // Tailwind's `img { height: auto }` (and the article/editor rules)
          // beat the presentational `height` attribute, so the author's height
          // only takes effect as an inline declaration. Strip a stale one
          // first: clearing the field must clear the height too.
          const style = mergeImageStyle(
            omitImageStyleProperty(attributes.style as string | null | undefined, "height"),
            buildImageStyle({ height: attributes.height }),
          );
          return style ? { style } : {};
        },
      },
    };
  },
});

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function imageHtml({ src, alt, caption }: WpImageInsertValue): string {
  const safeSrc = escapeHtml(src);
  const safeAlt = escapeHtml(alt ?? "");
  const img = `<img class="alignnone" src="${safeSrc}" alt="${safeAlt}" />`;

  if (!caption?.trim()) return `<figure class="wp-block-image alignnone">${img}</figure><p></p>`;

  return `<figure class="wp-block-image alignnone">${img}<figcaption>${escapeHtml(caption)}</figcaption></figure><p></p>`;
}

export function WpBlockCanvas({ value, onChange, onEditorStateChange, postId, postType = "post", ref }: { value: string; onChange: (value: string) => void; onEditorStateChange?: (state: WpLiveEditorState) => void; postId?: number; postType?: WpContentType; ref?: Ref<WpBlockCanvasHandle> }) {
  const [imageDialogOpen, setImageDialogOpen] = useState(false);
  const [attachmentDialogOpen, setAttachmentDialogOpen] = useState(false);
  const [galleryDialogOpen, setGalleryDialogOpen] = useState(false);
  const [galleryEdit, setGalleryEdit] = useState<{ from: number; images: WpGalleryImage[]; columns: string } | null>(null);
  const [imageDialogMode, setImageDialogMode] = useState<"insert" | "replace">("insert");

  // The chip reads the current post context through a stable ref so saving a
  // new draft (undefined id -> real id) never forces the editor to recreate.
  const postContextRef = useRef<WpAttachmentChipContext>({ postId, postType });

  useEffect(() => {
    postContextRef.current = { postId, postType };
  }, [postId, postType]);

  const attachmentNode = useMemo(
    () =>
      WpAttachmentNode.extend({
        addNodeView() {
          return ReactNodeViewRenderer((props) => (
            <WpAttachmentChip {...props} postContextRef={postContextRef} />
          ));
        },
      }),
    [],
  );

  const tabPanelNode = useMemo(
    () =>
      WpTabPanel.extend({
        addNodeView() {
          return ReactNodeViewRenderer(WpTabPanelView);
        },
      }),
    [],
  );

  const emitEditorState = useCallback((targetEditor: NonNullable<ReturnType<typeof useEditor>>) => {
    onEditorStateChange?.(getLiveEditorState(targetEditor));
  }, [onEditorStateChange]);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      // No auto-linking: linkifyjs turns file-ish text like "A.md" into
      // http://a.md (md = Moldova TLD) while typing, and that anchor is then
      // saved into the content. Links are added via the toolbar button.
      StarterKit.configure({
        link: { autolink: false, linkOnPaste: false },
      }),
      WpMoveBlockShortcuts,
      attachmentNode,
      WpTabs,
      tabPanelNode,
      WpTabsInvariants,
      WpGalleryCaption,
      WpGalleryItem,
      WpGallery,
      WpImage.configure({ inline: false, allowBase64: false }),
      WpTable.configure({ resizable: true, handleWidth: 5, cellMinWidth: 80 }),
      TableRow,
      WpTableHeader,
      WpTableCell,
      TextStyle,
      FontFamily,
      FontSize,
      TextAlign.configure({ types: ["heading", "paragraph", "tableCell", "tableHeader"] }),
      WpYoutube.configure({ controls: true, nocookie: true }),
      Placeholder.configure({ placeholder: "Type / to choose a block" }),
    ],
    content: value || "",
    editorProps: {
      attributes: {
        class: "wp-editor-canvas min-h-[420px] max-w-none px-1 py-3 text-lg leading-8 outline-none",
      },
    },
    onUpdate: ({ editor }) => {
      onChange(editor.getHTML());
      emitEditorState(editor);
    },
    onSelectionUpdate: ({ editor }) => emitEditorState(editor),
    onTransaction: ({ editor }) => emitEditorState(editor),
  });

  const focusBlock = useCallback((pos: number, type?: string) => {
    if (!editor) return;

    const safePos = Math.max(0, Math.min(pos, editor.state.doc.content.size));
    try {
      if (type === "image" || type === "table" || type === "youtube" || type === "horizontalRule") {
        editor.chain().focus().setNodeSelection(safePos).run();
      } else {
        editor.chain().focus().setTextSelection(Math.min(safePos + 1, editor.state.doc.content.size)).run();
      }
    } catch {
      editor.chain().focus().setTextSelection(Math.min(safePos, editor.state.doc.content.size)).run();
    }

    emitEditorState(editor);
  }, [editor, emitEditorState]);

  const updateImage = useCallback((attrs: WpImageAttrs) => {
    if (!editor) return;
    // Do not `.focus()` here: the sidebar fields call this on every keystroke,
    // and focusing the canvas steals the caret after the first character, so
    // the rest of the typed value lands in the document instead of the input.
    editor.commands.updateAttributes("image", normalizeImagePatch(attrs));
    onChange(editor.getHTML());
    emitEditorState(editor);
  }, [editor, emitEditorState, onChange]);

  const deleteSelectionOrBlock = useCallback((pos?: number) => {
    if (!editor) return;
    const chain = editor.chain().focus();
    if (typeof pos === "number") chain.setNodeSelection(Math.max(0, pos));
    chain.deleteSelection().run();
    onChange(editor.getHTML());
    emitEditorState(editor);
  }, [editor, emitEditorState, onChange]);

  const moveBlock = useCallback((direction: "up" | "down", pos?: number) => {
    if (!editor) return false;
    if (typeof pos === "number") {
      editor.chain().focus().setNodeSelection(Math.max(0, pos)).run();
    }

    return moveWpBlock(editor, direction);
  }, [editor]);

  const replaceSelectedImage = useCallback((image: WpImageInsertValue) => {
    updateImage({ src: image.src, alt: image.alt ?? "" });
  }, [updateImage]);

  const openReplaceImageDialog = useCallback(() => {
    setImageDialogMode("replace");
    setImageDialogOpen(true);
  }, []);

  const setPdfEmbedOverride = useCallback((pos: number, value: "inherit" | "viewer" | "card") => {
    if (!editor) return;
    // "inherit" removes the attribute so the block follows the document-level
    // toggle (spec-feature-pdf-viewer-toggle §3.2 REQ-004/§3.3 REQ-009).
    const pdfEmbed = value === "viewer" ? "1" : value === "card" ? "0" : null;
    editor
      .chain()
      .focus()
      .setNodeSelection(Math.max(0, pos))
      .updateAttributes("wpAttachment", { pdfEmbed })
      .run();
    onChange(editor.getHTML());
    emitEditorState(editor);
  }, [editor, emitEditorState, onChange]);

  const insertTabsBlock = useCallback(() => {
    if (!editor) return;
    editor.commands.insertTabsBlock();
    onChange(editor.getHTML());
    emitEditorState(editor);
  }, [editor, emitEditorState, onChange]);

  useImperativeHandle(
    ref,
    () => ({
      editor,
      focus: () => editor?.chain().focus().run(),
      focusBlock,
      updateImage,
      deleteSelectionOrBlock,
      moveBlock,
      replaceSelectedImage,
      openReplaceImageDialog,
    setTextAlign: (align) => editor?.chain().focus().setTextAlign(align).run(),
    setHeadingLevel: (level) => editor?.chain().focus().setHeading({ level }).run(),
    setPdfEmbedOverride,
    insertTabsBlock,
  }), [deleteSelectionOrBlock, editor, focusBlock, insertTabsBlock, moveBlock, openReplaceImageDialog, replaceSelectedImage, setPdfEmbedOverride, updateImage]);

  useEffect(() => {
    if (!editor) return;
    emitEditorState(editor);
  }, [editor, emitEditorState]);

  useEffect(() => {
    if (!editor) return;
    if (value !== editor.getHTML()) {
      editor.commands.setContent(value || "", { emitUpdate: false });
      emitEditorState(editor);
    }
  }, [editor, emitEditorState, value]);

  const insertImage = (image: WpImageInsertValue) => {
    if (imageDialogMode === "replace") {
      replaceSelectedImage(image);
      return;
    }

    editor?.chain().focus().insertContent(imageHtml(image)).run();
  };

  const insertGallery = (html: string) => {
    editor?.chain().focus().insertContent(html).run();
  };

  const openEditGalleryDialog = useCallback(() => {
    if (!editor) return;
    const active = getActiveGalleryRange(editor);
    if (!active) return;
    setGalleryEdit({
      from: active.from,
      images: getGalleryImages(active.node),
      columns: String(active.node.attrs.columns ?? 3),
    });
    setGalleryDialogOpen(true);
  }, [editor]);

  // Rebuild the gallery node in place. Items whose src survives the edit keep
  // their original node JSON (captions included); new items start bare.
  const applyGalleryEdit = useCallback((update: { images: WpGalleryImage[]; columns: string }) => {
    if (!editor || !galleryEdit) return;
    const node = editor.state.doc.nodeAt(galleryEdit.from);
    if (!node || node.type.name !== "wpGallery") {
      setGalleryEdit(null);
      return;
    }
    const json = buildGalleryNodeJson(update.images, update.columns, node);
    editor.chain().focus()
      .insertContentAt({ from: galleryEdit.from, to: galleryEdit.from + node.nodeSize }, json)
      .run();
    onChange(editor.getHTML());
    emitEditorState(editor);
    setGalleryEdit(null);
  }, [editor, emitEditorState, galleryEdit, onChange]);

  const handleGalleryDialogChange = useCallback((next: boolean) => {
    setGalleryDialogOpen(next);
    if (!next) setGalleryEdit(null);
  }, []);

  const openInsertImageDialog = () => {
    setImageDialogMode("insert");
    setImageDialogOpen(true);
  };

  const openInsertAttachmentDialog = () => setAttachmentDialogOpen(true);

  const insertAttachment = useCallback((value: WpAttachmentInsertValue) => {
    if (!editor) return;
    insertAttachmentAfterActiveBlock(editor, value);
  }, [editor]);

  return (
    <div className="min-w-0 max-w-full">
      {/* The toolbar lives outside the overflow-x shell: a sticky element
          inside a scroll container only sticks to that container. */}
      <WpInlineToolbar editor={editor} onImage={openInsertImageDialog} onFile={openInsertAttachmentDialog} onEditGallery={openEditGalleryDialog} />
      <div className="wp-editor-shell min-w-0 max-w-full overflow-x-auto rounded-2xl bg-white p-1 sm:p-2">
        <EditorContent editor={editor} />
        <WpSlashInserter editor={editor} onGallery={() => setGalleryDialogOpen(true)} onImage={openInsertImageDialog} />
      </div>
      <WpMediaInsertDialog open={imageDialogOpen} onOpenChange={setImageDialogOpen} onInsert={insertImage} title={imageDialogMode === "replace" ? "Replace image" : "Insert image"} />
      <WpAttachmentInsertDialog open={attachmentDialogOpen} onOpenChange={setAttachmentDialogOpen} onInsert={insertAttachment} />
      <WpGalleryInsertDialog
        open={galleryDialogOpen}
        onOpenChange={handleGalleryDialogChange}
        onInsert={insertGallery}
        onSave={applyGalleryEdit}
        initial={galleryEdit ? { images: galleryEdit.images, columns: galleryEdit.columns } : null}
      />
    </div>
  );
}
