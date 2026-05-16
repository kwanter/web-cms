"use client";

import { Button } from "@/components/ui/button";

import type { WpEditorDocument } from "@/components/cms/wp-editor/wp-editor-types";

export function WpPublishPanel({ document, disabled, onSaveDraft, onPublish }: { document: WpEditorDocument; disabled?: boolean; onSaveDraft: () => void; onPublish: () => void }) {
  const primary = document.status === "published" ? "Update" : document.status === "scheduled" ? "Schedule" : "Publish";
  return (
    <div className="flex items-center gap-2">
      <Button disabled={disabled} size="sm" type="button" variant="ghost" onClick={onSaveDraft}>Save draft</Button>
      <Button disabled={disabled} size="sm" type="button" onClick={onPublish}>{primary}</Button>
    </div>
  );
}
