"use client";

import { FileText, Heading2, ImageIcon, List, Pilcrow, Quote, Table2, Video, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useDialogPanel } from "@/hooks/use-dialog-panel";

import type { WpEditorOutlineItem, WpSelectedBlock } from "@/components/cms/wp-editor/wp-editor-state";

function iconForType(type: string) {
  if (type === "heading") return Heading2;
  if (type === "image") return ImageIcon;
  if (type === "table") return Table2;
  if (type === "bulletList" || type === "orderedList" || type === "listItem") return List;
  if (type === "blockquote") return Quote;
  if (type === "youtube") return Video;
  if (type === "paragraph") return Pilcrow;
  return FileText;
}

function ListContent({ items, selectedBlock, onSelect }: { items: WpEditorOutlineItem[]; selectedBlock: WpSelectedBlock | null; onSelect: (item: WpEditorOutlineItem) => void }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-2">
      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-500">No blocks yet. Start typing or use Inserter.</p>
      ) : items.map((item) => {
        const Icon = iconForType(item.type);
        const active = selectedBlock?.pos === item.pos && selectedBlock?.type === item.type;
        return (
          <button
            key={item.id}
            className={`group flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition ${active ? "bg-blue-50 text-blue-700 ring-1 ring-blue-200" : "text-slate-700 hover:bg-slate-100"}`}
            style={{ paddingLeft: `${12 + item.depth * 16}px` }}
            type="button"
            onClick={() => onSelect(item)}
          >
            <Icon className={`size-4 shrink-0 ${active ? "text-blue-600" : "text-slate-400 group-hover:text-slate-600"}`} />
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function WpListViewPanel({ items, open, selectedBlock, onClose, onSelect }: { items: WpEditorOutlineItem[]; open: boolean; selectedBlock: WpSelectedBlock | null; onClose: () => void; onSelect: (item: WpEditorOutlineItem) => void }) {
  const { panelRef, dialogProps } = useDialogPanel(open, onClose);
  if (!open) return null;

  const header = (
    <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
      <div className="min-w-0">
        <p className="font-semibold text-slate-900">List View</p>
        <p className="text-xs text-slate-500">{items.length} blocks</p>
      </div>
      <Button aria-label="Close list view" size="sm" type="button" variant="ghost" onClick={onClose}><X className="size-4" /></Button>
    </div>
  );

  return (
    <>
      <aside className="hidden h-[calc(100dvh-6rem)] w-72 shrink-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm 2xl:flex">
        {header}
        <ListContent items={items} selectedBlock={selectedBlock} onSelect={onSelect} />
      </aside>
      <div className="fixed inset-0 z-40 bg-slate-950/40 2xl:hidden" onClick={onClose} />
      <aside className="fixed left-0 top-0 z-50 flex h-dvh w-[min(88vw,360px)] flex-col overflow-hidden border-r border-slate-200 bg-white shadow-xl 2xl:hidden" {...dialogProps} ref={panelRef}>
        {header}
        <ListContent items={items} selectedBlock={selectedBlock} onSelect={onSelect} />
      </aside>
    </>
  );
}
