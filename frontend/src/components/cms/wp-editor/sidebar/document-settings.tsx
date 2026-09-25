"use client";

import { ExcerptPanel } from "@/components/cms/wp-editor/sidebar/excerpt-panel";
import { PageSettings } from "@/components/cms/wp-editor/sidebar/page-settings";
import { PdfViewerPanel } from "@/components/cms/wp-editor/sidebar/pdf-viewer-panel";
import { PermalinkPanel } from "@/components/cms/wp-editor/sidebar/permalink-panel";
import { PostSettings } from "@/components/cms/wp-editor/sidebar/post-settings";
import { StatusPanel } from "@/components/cms/wp-editor/sidebar/status-panel";

import type { WpEditorDocument } from "@/components/cms/wp-editor/wp-editor-types";

export function DocumentSettings({ document, onChange, onSlugChange }: { document: WpEditorDocument; onChange: (patch: Partial<WpEditorDocument>) => void; onSlugChange: (slug: string) => void }) {
  return (
    <div className="divide-y divide-slate-100">
      <StatusPanel document={document} onChange={onChange} />
      <PermalinkPanel slug={document.slug} onChange={onSlugChange} />
      {document.type === "post" ? <PostSettings document={document} onChange={onChange} /> : <PageSettings />}
      <PdfViewerPanel document={document} onChange={onChange} />
      <ExcerptPanel value={document.excerpt} onChange={(excerpt) => onChange({ excerpt })} />
    </div>
  );
}
