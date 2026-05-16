"use client";

import { useRef } from "react";

import { WpBlockCanvas, type WpBlockCanvasHandle } from "@/components/cms/wp-editor/wp-block-canvas";
import { WpTitleField } from "@/components/cms/wp-editor/wp-title-field";

import type { WpEditorDocument } from "@/components/cms/wp-editor/wp-editor-types";

export function WpEditorCanvas({ document, onTitleChange, onContentChange }: { document: WpEditorDocument; onTitleChange: (value: string) => void; onContentChange: (value: string) => void }) {
  const canvasRef = useRef<WpBlockCanvasHandle>(null);
  return (
    <main className="mx-auto w-full max-w-[840px] px-6 py-8">
      <WpTitleField value={document.title} onChange={onTitleChange} onEnter={() => canvasRef.current?.focus()} />
      <WpBlockCanvas ref={canvasRef} value={document.contentHtml} onChange={onContentChange} />
    </main>
  );
}
