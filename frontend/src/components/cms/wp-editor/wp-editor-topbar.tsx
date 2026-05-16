"use client";

import { ArrowLeft, ListTree, Plus, Settings } from "lucide-react";
import Link from "next/link";

import { WpPreviewMenu } from "@/components/cms/wp-editor/wp-preview-menu";
import { WpPublishPanel } from "@/components/cms/wp-editor/wp-publish-panel";
import { WpSaveStatus } from "@/components/cms/wp-editor/wp-save-status";
import { Button } from "@/components/ui/button";

import type { WpEditorDocument, WpSaveState, WpStatus } from "@/components/cms/wp-editor/wp-editor-types";

export function WpEditorTopbar({ document, saveState, onPreview, onSave }: { document: WpEditorDocument; saveState: WpSaveState; onPreview: () => void; onSave: (status?: WpStatus) => void }) {
  const busy = saveState === "saving" || saveState === "loading";
  const backHref = `/cms/dashboard/${document.type === "post" ? "posts" : "pages"}`;
  const scrollToInserter = () => globalThis.document?.getElementById("wp-quick-inserter")?.scrollIntoView({ behavior: "smooth", block: "center" });
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-white px-3 shadow-sm">
      <div className="flex items-center gap-1">
        <Button asChild size="sm" variant="ghost"><Link href={backHref} aria-label="Back"><ArrowLeft className="size-4" /></Link></Button>
        <Button size="sm" type="button" variant="outline" onClick={scrollToInserter}><Plus className="mr-2 size-4" />Inserter</Button>
        <Button disabled size="sm" title="List view belum tersedia" type="button" variant="ghost"><ListTree className="mr-2 size-4" />List view</Button>
      </div>
      <div className="hidden text-sm font-medium text-slate-600 md:block">WP Editor · {document.type === "post" ? "Post" : "Page"}</div>
      <div className="flex items-center gap-3">
        <WpSaveStatus state={saveState} />
        <WpPreviewMenu disabled={busy} onPreview={onPreview} />
        <WpPublishPanel document={document} disabled={busy} onSaveDraft={() => onSave("draft")} onPublish={() => onSave(document.status === "scheduled" ? "scheduled" : "published")} />
        <Button disabled size="sm" title="Sidebar settings aktif di kanan" type="button" variant="ghost"><Settings className="size-4" /></Button>
      </div>
    </header>
  );
}
