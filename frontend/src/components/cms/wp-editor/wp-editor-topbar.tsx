"use client";

import { ArrowLeft, CheckCircle2, Eye, ListTree, PanelRightClose, PanelRightOpen, Plus, Save } from "lucide-react";
import Link from "next/link";

import { WpPreviewMenu } from "@/components/cms/wp-editor/wp-preview-menu";
import {
  primarySaveLabel,
  primarySaveStatus,
  publicationProblem,
} from "@/components/cms/wp-editor/wp-publication";
import { Button } from "@/components/ui/button";

import type { WpEditorDocument, WpSaveState, WpStatus } from "@/components/cms/wp-editor/wp-editor-types";

export function WpEditorTopbar({ document, listViewOpen, saveState, sidebarOpen, onPreview, onSave, onToggleListView, onToggleSidebar }: { document: WpEditorDocument; listViewOpen: boolean; saveState: WpSaveState; sidebarOpen: boolean; onPreview: () => void; onSave: (status?: WpStatus) => void; onToggleListView: () => void; onToggleSidebar: () => void }) {
  const typeLabel = document.type === "page" ? "Page" : "Post";
  // Back returns to the listing this editor belongs to (Berita / Halaman),
  // not the dashboard.
  const backHref = document.type === "page" ? "/cms/dashboard/pages" : "/cms/dashboard/posts";
  const stateLabel = saveState === "saving" ? "Saving…" : saveState === "saved" ? "Saved" : "Unsaved";
  const busy = saveState === "saving" || saveState === "loading";
  // The primary action follows the record's own status. Before this, every
  // click forced "published", so a status picked in the sidebar (Scheduled)
  // was silently overwritten and could never be saved.
  const primaryProblem = publicationProblem(document);
  const focusQuickInserter = () => window.document.getElementById("wp-quick-inserter")?.scrollIntoView({ block: "center", behavior: "smooth" });

  return (
    <header className="sticky top-0 z-30 w-full overflow-hidden border-b border-slate-200/80 bg-white/90 backdrop-blur-xl">
      <div className="mx-auto flex min-h-16 w-full max-w-[1800px] min-w-0 flex-wrap items-center gap-2 px-3 py-2 lg:flex-nowrap lg:px-4">
        <div className="flex min-w-0 shrink-0 items-center gap-2">
          <Button asChild size="sm" variant="ghost"><Link href={backHref}><ArrowLeft className="size-4" /><span className="hidden sm:inline">Back</span></Link></Button>
          <div className="h-6 w-px bg-slate-200" />
          <Button className="hidden sm:inline-flex" size="sm" type="button" variant="outline" onClick={focusQuickInserter}><Plus className="mr-2 size-4" />Add block</Button>
          <Button aria-pressed={listViewOpen} className={`shrink-0 ${listViewOpen ? "border-blue-200 bg-blue-50 text-blue-700" : ""}`} size="sm" type="button" variant="outline" onClick={onToggleListView}><ListTree className="mr-2 size-4" />List View</Button>
        </div>

        <div className="order-3 min-w-0 flex-[1_1_100%] text-center lg:order-none lg:flex-1">
          <div className="mx-auto inline-flex max-w-full items-center gap-2 rounded-full border border-slate-200 bg-slate-50/80 px-2.5 py-1 text-xs text-slate-500">
            <span>WP Editor</span><span className="text-slate-300">/</span><span>{typeLabel}</span><span className="text-slate-300">/</span><span className="truncate font-medium text-slate-900">{document.status}</span>
          </div>
        </div>

        <div className="flex min-w-0 flex-1 items-center justify-end gap-2 overflow-x-auto lg:flex-none">
          <span className={`hidden items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium sm:inline-flex ${saveState === "saved" ? "bg-emerald-50 text-emerald-700" : saveState === "saving" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-600"}`}>
            <CheckCircle2 className="size-3.5" />{stateLabel}
          </span>
          <WpPreviewMenu onPreview={onPreview} />
          {document.status !== "published" ? (
            <Button className="shrink-0" disabled={busy} size="sm" type="button" variant="outline" onClick={() => onSave("draft")}><Save className="mr-2 size-4" />Save draft</Button>
          ) : null}
          <Button className="shrink-0" disabled={busy || primaryProblem !== null} size="sm" title={primaryProblem ?? undefined} type="button" onClick={() => onSave(primarySaveStatus(document.status))}>{primarySaveLabel(document.status)}</Button>
          <Button aria-pressed={sidebarOpen} aria-label="Toggle settings" className={sidebarOpen ? "bg-slate-900 text-white hover:bg-slate-800" : ""} size="icon" type="button" variant={sidebarOpen ? "default" : "outline"} onClick={onToggleSidebar}>
            {sidebarOpen ? <PanelRightClose className="size-4" /> : <PanelRightOpen className="size-4" />}
          </Button>
        </div>
      </div>
    </header>
  );
}
