"use client";

import { AlignCenter, AlignJustify, AlignLeft, AlignRight, ArrowDown, ArrowUp, FileText, Heading2, MousePointer2, Table2, Trash2 } from "lucide-react";

import { ImageSettings } from "@/components/cms/wp-editor/sidebar/image-settings";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

import type { WpBlockCanvasHandle } from "@/components/cms/wp-editor/wp-block-canvas";
import type { WpSelectedBlock } from "@/components/cms/wp-editor/wp-editor-state";
import type { RefObject } from "react";

function BlockSummary({ block }: { block: WpSelectedBlock }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-blue-50 p-2 text-blue-600"><MousePointer2 className="size-4" /></div>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Selected block</p>
          <p className="mt-1 truncate font-semibold text-slate-950">{block.label}</p>
          <p className="text-xs text-slate-500">{block.type} · position {block.pos}</p>
        </div>
      </div>
    </section>
  );
}

function isPdfAttachment(attrs?: Record<string, unknown>): boolean {
  const mime = typeof attrs?.fileMime === "string" ? attrs.fileMime : "";
  const name = typeof attrs?.fileName === "string" ? attrs.fileName : "";
  return mime === "application/pdf" || name.toLowerCase().endsWith(".pdf");
}

export function BlockSettings({ block, canvasRef, onReplaceImage, onOpenListView }: { block: WpSelectedBlock | null; canvasRef: RefObject<WpBlockCanvasHandle | null>; onReplaceImage: () => void; onOpenListView?: () => void }) {
  if (!block) {
    return (
      <div className="space-y-4 p-4 text-sm">
        <section className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center">
          <MousePointer2 className="mx-auto mb-3 size-8 text-slate-400" />
          <p className="font-semibold text-slate-900">No block selected</p>
          <p className="mt-1 text-slate-500">Select content in the canvas or use List View to inspect a block.</p>
          {onOpenListView ? <Button className="mt-4" size="sm" type="button" variant="outline" onClick={onOpenListView}>Open List View</Button> : null}
        </section>
      </div>
    );
  }

  if (block.type === "image") {
    return <div className="p-4"><ImageSettings block={block} canvasRef={canvasRef} onReplaceImage={onReplaceImage} /></div>;
  }

  return (
    <div className="min-w-0 space-y-4 overflow-hidden p-4 text-sm">
      <BlockSummary block={block} />

      {(block.type === "paragraph" || block.type === "heading" || block.type === "tableCell" || block.type === "tableHeader") ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center gap-2"><Heading2 className="size-4 text-blue-500" /><Label>Typography</Label></div>
          <div className="grid grid-cols-4 gap-2">
            <Button size="sm" type="button" variant="outline" onClick={() => canvasRef.current?.setTextAlign("left")}><AlignLeft className="size-4" /></Button>
            <Button size="sm" type="button" variant="outline" onClick={() => canvasRef.current?.setTextAlign("center")}><AlignCenter className="size-4" /></Button>
            <Button size="sm" type="button" variant="outline" onClick={() => canvasRef.current?.setTextAlign("right")}><AlignRight className="size-4" /></Button>
            <Button size="sm" type="button" variant="outline" onClick={() => canvasRef.current?.setTextAlign("justify")}><AlignJustify className="size-4" /></Button>
          </div>
          {block.type === "heading" ? (
            <div className="mt-4 space-y-2">
              <Label>Heading level</Label>
              <select className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm" value={block.level ?? 2} onChange={(event) => canvasRef.current?.setHeadingLevel(Number(event.target.value) as 2 | 3 | 4)}>
                <option value={2}>Heading 2</option>
                <option value={3}>Heading 3</option>
                <option value={4}>Heading 4</option>
              </select>
            </div>
          ) : null}
        </section>
      ) : null}

      {block.type === "table" ? (
        <section className="rounded-2xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-800">
          <div className="mb-2 flex items-center gap-2 font-semibold"><Table2 className="size-4" />Table tools</div>
          Use the inline toolbar while your cursor is inside the table for rows, columns, headers, merge, alignment, and cell background.
        </section>
      ) : null}

      {block.type === "wpAttachment" && isPdfAttachment(block.attrs) ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center gap-2"><FileText className="size-4 text-blue-500" /><Label htmlFor="wp-block-pdf-viewer-override">PDF Viewer</Label></div>
          <select
            id="wp-block-pdf-viewer-override"
            className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm"
            value={typeof block.attrs?.pdfEmbed === "string" && block.attrs.pdfEmbed === "0" ? "card" : block.attrs?.pdfEmbed === "1" ? "viewer" : "inherit"}
            onChange={(event) => canvasRef.current?.setPdfEmbedOverride(block.pos, event.target.value as "inherit" | "viewer" | "card")}
          >
            <option value="inherit">Ikut pengaturan dokumen</option>
            <option value="viewer">Selalu tampil sebagai viewer</option>
            <option value="card">Selalu kartu unduhan</option>
          </select>
        </section>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        <Button className="w-full" type="button" variant="outline" aria-label="Move up" onClick={() => canvasRef.current?.moveBlock("up", block.pos)}>
          <ArrowUp className="mr-2 size-4" />Move up
        </Button>
        <Button className="w-full" type="button" variant="outline" aria-label="Move down" onClick={() => canvasRef.current?.moveBlock("down", block.pos)}>
          <ArrowDown className="mr-2 size-4" />Move down
        </Button>
      </div>

      <Button className="w-full" type="button" variant="outline" onClick={() => canvasRef.current?.deleteSelectionOrBlock(block.pos)}>
        <Trash2 className="mr-2 size-4" />Remove selected block
      </Button>
    </div>
  );
}
