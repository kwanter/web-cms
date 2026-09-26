"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

import type { WpEditorDocument } from "@/components/cms/wp-editor/wp-editor-types";

export function PdfViewerPanel({ document, onChange }: { document: WpEditorDocument; onChange: (patch: Partial<WpEditorDocument>) => void }) {
  return (
    <section className="space-y-3 p-4">
      <h3 className="text-sm font-semibold text-slate-900">PDF Viewer</h3>
      <div className="flex items-center gap-2">
        <Checkbox
          id="wp-editor-pdf-viewer"
          checked={document.pdfViewerEnabled}
          onCheckedChange={(checked) => onChange({ pdfViewerEnabled: checked === true })}
        />
        <Label htmlFor="wp-editor-pdf-viewer" className="text-sm font-normal text-slate-700">
          Render lampiran PDF secara inline
        </Label>
      </div>
    </section>
  );
}
