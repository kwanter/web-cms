"use client";

import Image from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import { Table } from "@tiptap/extension-table";
import { TableCell } from "@tiptap/extension-table-cell";
import { TableHeader } from "@tiptap/extension-table-header";
import { TableRow } from "@tiptap/extension-table-row";
import TextAlign from "@tiptap/extension-text-align";
import Youtube from "@tiptap/extension-youtube";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useImperativeHandle, useState } from "react";

import { WpGalleryInsertDialog } from "@/components/cms/wp-editor/wp-gallery-insert-dialog";
import { WpInlineToolbar } from "@/components/cms/wp-editor/wp-inline-toolbar";
import { WpMediaInsertDialog } from "@/components/cms/wp-editor/wp-media-insert-dialog";
import { WpSlashInserter } from "@/components/cms/wp-editor/wp-slash-inserter";

import type { WpImageInsertValue } from "@/components/cms/wp-editor/wp-media-insert-dialog";
import type { Ref } from "react";

export type WpBlockCanvasHandle = {
  focus: () => void;
};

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
  const img = `<img src="${safeSrc}" alt="${safeAlt}" />`;

  if (!caption?.trim()) return `<figure class="wp-block-image">${img}</figure><p></p>`;

  return `<figure class="wp-block-image">${img}<figcaption>${escapeHtml(caption)}</figcaption></figure><p></p>`;
}

export function WpBlockCanvas({ value, onChange, ref }: { value: string; onChange: (value: string) => void; ref?: Ref<WpBlockCanvasHandle> }) {
  const [imageDialogOpen, setImageDialogOpen] = useState(false);
  const [galleryDialogOpen, setGalleryDialogOpen] = useState(false);
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit,
      Image.configure({ inline: false, allowBase64: false }),
      Table.configure({ resizable: true, handleWidth: 5, cellMinWidth: 80 }),
      TableRow,
      TableHeader,
      TableCell,
      TextAlign.configure({ types: ["heading", "paragraph", "tableCell", "tableHeader"] }),
      Youtube.configure({ controls: true, nocookie: true }),
      Placeholder.configure({ placeholder: "Type / to choose a block" }),
    ],
    content: value || "",
    editorProps: {
      attributes: {
        class: "wp-editor-canvas min-h-[520px] max-w-none px-1 py-4 text-lg leading-8 outline-none",
      },
    },
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
  });

  useImperativeHandle(ref, () => ({
    focus: () => editor?.chain().focus().run(),
  }), [editor]);

  useEffect(() => {
    if (!editor) return;
    if (value !== editor.getHTML()) {
      editor.commands.setContent(value || "", { emitUpdate: false });
    }
  }, [editor, value]);

  const insertImage = (image: WpImageInsertValue) => {
    editor?.chain().focus().insertContent(imageHtml(image)).run();
  };

  const insertGallery = (html: string) => {
    editor?.chain().focus().insertContent(html).run();
  };

  return (
    <div className="rounded-lg border border-dashed border-slate-200 bg-white px-8 py-6 shadow-sm">
      <WpInlineToolbar editor={editor} onImage={() => setImageDialogOpen(true)} />
      <EditorContent editor={editor} />
      <WpSlashInserter editor={editor} onGallery={() => setGalleryDialogOpen(true)} onImage={() => setImageDialogOpen(true)} />
      <WpMediaInsertDialog open={imageDialogOpen} onOpenChange={setImageDialogOpen} onInsert={insertImage} />
      <WpGalleryInsertDialog open={galleryDialogOpen} onOpenChange={setGalleryDialogOpen} onInsert={insertGallery} />
    </div>
  );
}
