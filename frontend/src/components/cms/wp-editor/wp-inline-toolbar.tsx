"use client";

import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Columns3,
  Grid2X2Plus,
  Heading2,
  Heading3,
  ImageIcon,
  Italic,
  List,
  ListOrdered,
  Merge,
  MinusSquare,
  PaintBucket,
  PlusSquare,
  Quote,
  Redo2,
  Rows3,
  SeparatorHorizontal,
  Split,
  Table2,
  Trash2,
  Undo2,
} from "lucide-react";
import { useEffect, useState } from "react";

import { getWpToolbarBlockType, type WpToolbarBlockType } from "@/components/cms/wp-editor/wp-inline-toolbar-state";
import { Button } from "@/components/ui/button";

import type { Editor } from "@tiptap/react";

function ToolButton({ label, active, disabled, onClick, children }: { label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <Button aria-label={label} className={`h-8 shrink-0 px-2 ${active ? "bg-slate-900 text-white hover:bg-slate-800" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"}`} disabled={disabled} size="sm" title={label} type="button" variant="ghost" onClick={onClick}>
      {children}
    </Button>
  );
}

function useToolbarTick(editor: Editor | null) {
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!editor) return;

    const rerender = () => setTick((current) => current + 1);
    editor.on("selectionUpdate", rerender);
    editor.on("transaction", rerender);
    editor.on("update", rerender);

    return () => {
      editor.off("selectionUpdate", rerender);
      editor.off("transaction", rerender);
      editor.off("update", rerender);
    };
  }, [editor]);
}

function setBlockType(editor: Editor, value: WpToolbarBlockType) {
  if (value === "heading-2") {
    editor.chain().focus().setHeading({ level: 2 }).run();
    return;
  }

  if (value === "heading-3") {
    editor.chain().focus().setHeading({ level: 3 }).run();
    return;
  }

  editor.chain().focus().setParagraph().run();
}

function insertTableFromPrompt(editor: Editor) {
  const rows = Number.parseInt(window.prompt("Rows", "3") ?? "3", 10);
  const cols = Number.parseInt(window.prompt("Columns", "3") ?? "3", 10);
  const safeRows = Number.isFinite(rows) ? Math.min(Math.max(rows, 1), 20) : 3;
  const safeCols = Number.isFinite(cols) ? Math.min(Math.max(cols, 1), 10) : 3;
  editor.chain().focus().insertTable({ rows: safeRows, cols: safeCols, withHeaderRow: true }).run();
}

function setCellBackground(editor: Editor, color: string) {
  editor.chain().focus().setCellAttribute("backgroundColor", color).run();
}

function TableToolbar({ editor }: { editor: Editor }) {
  return (
    <div className="flex max-w-full items-center gap-1 overflow-x-auto border-l border-slate-100 pl-1">
      <ToolButton label="Row before" onClick={() => editor.chain().focus().addRowBefore().run()}><Rows3 className="size-4" /></ToolButton>
      <ToolButton label="Row after" onClick={() => editor.chain().focus().addRowAfter().run()}><PlusSquare className="size-4" /></ToolButton>
      <ToolButton label="Delete row" onClick={() => editor.chain().focus().deleteRow().run()}><MinusSquare className="size-4" /></ToolButton>
      <ToolButton label="Column before" onClick={() => editor.chain().focus().addColumnBefore().run()}><Columns3 className="size-4" /></ToolButton>
      <ToolButton label="Column after" onClick={() => editor.chain().focus().addColumnAfter().run()}><PlusSquare className="size-4 rotate-90" /></ToolButton>
      <ToolButton label="Delete column" onClick={() => editor.chain().focus().deleteColumn().run()}><MinusSquare className="size-4 rotate-90" /></ToolButton>
      <ToolButton label="Header row" onClick={() => editor.chain().focus().toggleHeaderRow().run()}>HR</ToolButton>
      <ToolButton label="Header column" onClick={() => editor.chain().focus().toggleHeaderColumn().run()}>HC</ToolButton>
      <ToolButton label="Merge cells" onClick={() => editor.chain().focus().mergeCells().run()}><Merge className="size-4" /></ToolButton>
      <ToolButton label="Split cell" onClick={() => editor.chain().focus().splitCell().run()}><Split className="size-4" /></ToolButton>
      <ToolButton label="Align left" onClick={() => editor.chain().focus().setTextAlign("left").run()}><AlignLeft className="size-4" /></ToolButton>
      <ToolButton label="Align center" onClick={() => editor.chain().focus().setTextAlign("center").run()}><AlignCenter className="size-4" /></ToolButton>
      <ToolButton label="Align right" onClick={() => editor.chain().focus().setTextAlign("right").run()}><AlignRight className="size-4" /></ToolButton>
      <ToolButton label="Cell gray" onClick={() => setCellBackground(editor, "#f1f5f9")}><PaintBucket className="size-4" /></ToolButton>
      <ToolButton label="Cell yellow" onClick={() => setCellBackground(editor, "#fef9c3")}>Y</ToolButton>
      <ToolButton label="Cell blue" onClick={() => setCellBackground(editor, "#dbeafe")}>B</ToolButton>
      <ToolButton label="Clear cell color" onClick={() => setCellBackground(editor, "")}>Clear</ToolButton>
      <ToolButton label="Fix tables" onClick={() => editor.chain().focus().fixTables().run()}><Grid2X2Plus className="size-4" /></ToolButton>
      <ToolButton label="Delete table" onClick={() => editor.chain().focus().deleteTable().run()}><Trash2 className="size-4" /></ToolButton>
    </div>
  );
}

export function WpInlineToolbar({ editor, onImage }: { editor: Editor | null; onImage: () => void }) {
  useToolbarTick(editor);

  if (!editor) return null;

  const blockType = getWpToolbarBlockType(editor);
  const inTable = editor.isActive("table");

  return (
    <div className="sticky top-[4.25rem] z-20 mb-3 flex max-w-full justify-center overflow-visible">
      <div className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white/95 p-1 shadow-md shadow-slate-900/5 backdrop-blur">
      <select
        aria-label="Block type"
        className="h-8 shrink-0 rounded-lg border border-slate-200 bg-white px-2 text-sm font-medium text-slate-700 outline-none hover:border-slate-300 focus:border-slate-900"
        value={blockType}
        onChange={(event) => setBlockType(editor, event.target.value as WpToolbarBlockType)}
      >
        <option value="paragraph">Paragraph</option>
        <option value="heading-2">Heading 2</option>
        <option value="heading-3">Heading 3</option>
      </select>
      <span className="mx-1 h-6 w-px shrink-0 bg-slate-100" />
      <ToolButton label="Undo" disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()}><Undo2 className="size-4" /></ToolButton>
      <ToolButton label="Redo" disabled={!editor.can().redo()} onClick={() => editor.chain().focus().redo().run()}><Redo2 className="size-4" /></ToolButton>
      <span className="mx-1 h-6 w-px shrink-0 bg-slate-100" />
      <ToolButton label="Heading 2" active={blockType === "heading-2"} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}><Heading2 className="size-4" /></ToolButton>
      <ToolButton label="Heading 3" active={blockType === "heading-3"} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}><Heading3 className="size-4" /></ToolButton>
      <ToolButton label="Bold" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}><Bold className="size-4" /></ToolButton>
      <ToolButton label="Italic" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic className="size-4" /></ToolButton>
      <ToolButton label="Bullet list" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}><List className="size-4" /></ToolButton>
      <ToolButton label="Numbered list" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}><ListOrdered className="size-4" /></ToolButton>
      <ToolButton label="Quote" active={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()}><Quote className="size-4" /></ToolButton>
      <ToolButton label="Separator" onClick={() => editor.chain().focus().setHorizontalRule().run()}><SeparatorHorizontal className="size-4" /></ToolButton>
      <ToolButton label="Image" onClick={onImage}><ImageIcon className="size-4" /></ToolButton>
      <ToolButton label="Insert table" onClick={() => insertTableFromPrompt(editor)}><Table2 className="size-4" /></ToolButton>
      {inTable ? <TableToolbar editor={editor} /> : null}
      </div>
    </div>
  );
}
