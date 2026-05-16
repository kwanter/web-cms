"use client";

import { AlertCircle } from "lucide-react";

import { useWpEditorDocument } from "@/components/cms/wp-editor/use-wp-editor-document";
import { WpEditorCanvas } from "@/components/cms/wp-editor/wp-editor-canvas";
import { WpEditorSidebar } from "@/components/cms/wp-editor/wp-editor-sidebar";
import { WpEditorTopbar } from "@/components/cms/wp-editor/wp-editor-topbar";

import type { WpEditorScreenProps, WpStatus } from "@/components/cms/wp-editor/wp-editor-types";

export function WpEditorScreen({ type, id }: WpEditorScreenProps) {
  const editor = useWpEditorDocument(type, id);

  const handleSave = (status?: WpStatus) => {
    void editor.save(status);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-950">
      <WpEditorTopbar document={editor.document} saveState={editor.saveState} onPreview={() => void editor.preview()} onSave={handleSave} />
      {editor.error ? (
        <div className="mx-auto mt-4 flex max-w-3xl items-center gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="size-4" />{editor.error}
        </div>
      ) : null}
      <div className="flex">
        <WpEditorCanvas document={editor.document} onTitleChange={(title) => editor.updateDocument({ title })} onContentChange={(contentHtml) => editor.updateDocument({ contentHtml })} />
        <WpEditorSidebar document={editor.document} onChange={editor.updateDocument} onSlugChange={editor.updateSlug} />
      </div>
    </div>
  );
}
