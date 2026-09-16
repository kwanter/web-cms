"use client";

import { FileText, MousePointer2, Settings2, X } from "lucide-react";

import { BlockSettings } from "@/components/cms/wp-editor/sidebar/block-settings";
import { DocumentSettings } from "@/components/cms/wp-editor/sidebar/document-settings";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDialogPanel } from "@/hooks/use-dialog-panel";

import type { WpBlockCanvasHandle } from "@/components/cms/wp-editor/wp-block-canvas";
import type { WpSelectedBlock } from "@/components/cms/wp-editor/wp-editor-state";
import type { WpEditorDocument } from "@/components/cms/wp-editor/wp-editor-types";
import type { RefObject } from "react";

type SidebarTab = "document" | "block";

export function WpEditorSidebar({ document, open, tab, selectedBlock, canvasRef, onChange, onClose, onOpenListView, onReplaceImage, onSlugChange, onTabChange }: { document: WpEditorDocument; open: boolean; tab: SidebarTab; selectedBlock: WpSelectedBlock | null; canvasRef: RefObject<WpBlockCanvasHandle | null>; onChange: (patch: Partial<WpEditorDocument>) => void; onClose: () => void; onOpenListView?: () => void; onReplaceImage: () => void; onSlugChange: (slug: string) => void; onTabChange: (tab: SidebarTab) => void }) {
  const { panelRef, dialogProps } = useDialogPanel(open, onClose);
  if (!open) return null;

  const content = (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="shrink-0 rounded-lg bg-slate-100 p-1.5 text-slate-700"><Settings2 className="size-4" /></div>
          <div className="min-w-0">
            <p className="truncate font-semibold text-slate-950">Inspector</p>
            <p className="truncate text-xs text-slate-500">{selectedBlock ? selectedBlock.label : "Document settings"}</p>
          </div>
        </div>
        <Button className="xl:hidden" size="icon" type="button" variant="ghost" onClick={onClose}><X className="size-4" /></Button>
      </div>

      <Tabs className="min-h-0 flex-1 overflow-hidden" value={tab} onValueChange={(value) => onTabChange(value as SidebarTab)}>
        <div className="border-b border-slate-100 px-4 py-2.5">
          <TabsList className="grid h-9 w-full min-w-0 grid-cols-2 bg-slate-100/80 p-1">
            <TabsTrigger className="min-w-0" value="document"><FileText className="mr-2 size-4 shrink-0" /><span className="truncate">Document</span></TabsTrigger>
            <TabsTrigger className="min-w-0" value="block"><MousePointer2 className="mr-2 size-4 shrink-0" /><span className="truncate">Block</span></TabsTrigger>
          </TabsList>
        </div>
        <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
          <TabsContent value="document" className="m-0 p-3">
            <div className="overflow-hidden rounded-2xl border border-slate-100 bg-slate-50/50">
              <DocumentSettings document={document} onChange={onChange} onSlugChange={onSlugChange} />
            </div>
          </TabsContent>
          <TabsContent value="block" className="m-0">
            <BlockSettings block={selectedBlock} canvasRef={canvasRef} onOpenListView={onOpenListView} onReplaceImage={onReplaceImage} />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );

  return (
    <>
      {/* Sticky inspector: stays beside the document while it scrolls;
          the form scrolls internally (height fits under the topbar). */}
      <aside className="sticky top-24 hidden h-[calc(100dvh-6rem)] w-80 shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:flex 2xl:w-96">{content}</aside>
      <div className="fixed inset-0 z-40 bg-slate-950/40 xl:hidden" onClick={onClose} />
      <aside className="fixed right-0 top-0 z-50 h-dvh w-[min(92vw,420px)] overflow-hidden border-l border-slate-200 bg-white shadow-xl xl:hidden" {...dialogProps} ref={panelRef}>{content}</aside>
    </>
  );
}
