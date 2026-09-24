"use client";

import { WpBlockCanvas, type WpBlockCanvasHandle } from "@/components/cms/wp-editor/wp-block-canvas";
import { WpTitleField } from "@/components/cms/wp-editor/wp-title-field";

import type { WpLiveEditorState } from "@/components/cms/wp-editor/wp-editor-state";
import type { WpEditorDocument } from "@/components/cms/wp-editor/wp-editor-types";
import type { RefObject } from "react";

export function WpEditorCanvas({ document, canvasRef, onContentChange, onEditorStateChange, onTitleChange }: { document: WpEditorDocument; canvasRef: RefObject<WpBlockCanvasHandle | null>; onContentChange: (content: string) => void; onEditorStateChange?: (state: WpLiveEditorState) => void; onTitleChange: (title: string) => void }) {
  return (
    <section className="mx-auto w-full max-w-5xl min-w-0 overflow-x-clip rounded-3xl border border-slate-200/80 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-5 py-5 sm:px-8">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">{document.type === "page" ? "Page" : "Post"} editor</p>
        <WpTitleField value={document.title} onChange={onTitleChange} />
      </div>
      <div className="min-w-0 max-w-full overflow-x-clip px-5 py-6 sm:px-8 lg:px-10">
        <WpBlockCanvas ref={canvasRef} value={document.contentHtml} onChange={onContentChange} onEditorStateChange={onEditorStateChange} postId={document.id} postType={document.type} />
      </div>
    </section>
  );
}
