"use client";

import { AlertCircle } from "lucide-react";
import { useRef, useState } from "react";

import { useWpEditorDocument } from "@/components/cms/wp-editor/use-wp-editor-document";
import { WpEditorCanvas } from "@/components/cms/wp-editor/wp-editor-canvas";
import { WpEditorSidebar } from "@/components/cms/wp-editor/wp-editor-sidebar";
import { WpEditorTopbar } from "@/components/cms/wp-editor/wp-editor-topbar";
import { WpListViewPanel } from "@/components/cms/wp-editor/wp-list-view-panel";

import type { WpBlockCanvasHandle } from "@/components/cms/wp-editor/wp-block-canvas";
import type { WpLiveEditorState } from "@/components/cms/wp-editor/wp-editor-state";
import type { WpEditorScreenProps, WpStatus } from "@/components/cms/wp-editor/wp-editor-types";

type SidebarTab = "document" | "block";

export function WpEditorScreen({ type, id }: WpEditorScreenProps) {
  const editor = useWpEditorDocument(type, id);
  const canvasRef = useRef<WpBlockCanvasHandle>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("document");
  const [listViewOpen, setListViewOpen] = useState(false);
  const [liveState, setLiveState] = useState<WpLiveEditorState>({ selectedBlock: null, outline: [], canUndo: false, canRedo: false });

  const handleSave = (status?: WpStatus) => {
    // A refused save (still loading, or an invalid status/date pair) puts its
    // reason in the lifecycle error, which this screen renders below.
    void editor.save(status).catch(() => undefined);
  };

  const toggleSidebar = () => {
    setSidebarOpen((open) => !open);
    setSidebarTab(liveState.selectedBlock ? "block" : "document");
  };

  const selectOutlineItem = (item: WpLiveEditorState["outline"][number]) => {
    canvasRef.current?.focusBlock(item.pos, item.type);
    setSidebarOpen(true);
    setSidebarTab("block");
  };

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-slate-100 text-slate-950">
      <WpEditorTopbar
        document={editor.document}
        listViewOpen={listViewOpen}
        saveState={editor.saveState}
        sidebarOpen={sidebarOpen}
        onPreview={() => void editor.preview()}
        onSave={handleSave}
        onToggleListView={() => setListViewOpen((open) => !open)}
        onToggleSidebar={toggleSidebar}
      />
      {editor.error ? (
        <div className="mx-auto mt-4 flex max-w-3xl items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 shadow-sm">
          <AlertCircle className="size-4" />{editor.error}
        </div>
      ) : null}
      <div className="mx-auto flex w-full max-w-[1800px] min-w-0 gap-4 overflow-x-clip px-3 py-4 lg:px-4 xl:gap-5">
        <WpListViewPanel items={liveState.outline} open={listViewOpen} selectedBlock={liveState.selectedBlock} onClose={() => setListViewOpen(false)} onSelect={selectOutlineItem} />
        <main className="min-w-0 flex-1 overflow-x-clip">
          <WpEditorCanvas
            canvasRef={canvasRef}
            document={editor.document}
            onContentChange={(contentHtml) => editor.updateDocument({ contentHtml })}
            onEditorStateChange={setLiveState}
            onTitleChange={(title) => editor.updateDocument({ title })}
          />
        </main>
        <WpEditorSidebar
          canvasRef={canvasRef}
          document={editor.document}
          open={sidebarOpen}
          selectedBlock={liveState.selectedBlock}
          tab={sidebarTab}
          onChange={editor.updateDocument}
          onClose={() => setSidebarOpen(false)}
          onOpenListView={() => setListViewOpen(true)}
          onReplaceImage={() => canvasRef.current?.openReplaceImageDialog()}
          onSlugChange={editor.updateSlug}
          onTabChange={setSidebarTab}
        />
      </div>
    </div>
  );
}
