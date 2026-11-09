"use client";

import { publicationProblem } from "@/components/cms/wp-editor/wp-publication";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import type { WpEditorDocument, WpStatus } from "@/components/cms/wp-editor/wp-editor-types";

export function StatusPanel({ document, onChange }: { document: WpEditorDocument; onChange: (patch: Partial<WpEditorDocument>) => void }) {
  const problem = publicationProblem(document);
  return (
    <section className="space-y-3 p-4">
      <h3 className="text-sm font-semibold text-slate-900">Status</h3>
      <div className="space-y-2">
        <Label>Status publikasi</Label>
        <Select value={document.status} onValueChange={(value) => onChange({ status: value as WpStatus })}>
          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="draft">Draft</SelectItem>
            <SelectItem value="published">Published</SelectItem>
            <SelectItem value="scheduled">Scheduled</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>Jadwal publish</Label>
        <Input type="datetime-local" value={document.publishedAt?.slice(0, 16) ?? ""} onChange={(event) => onChange({ publishedAt: event.target.value || null })} />
        {problem ? <p className="text-xs text-red-600">{problem}</p> : null}
      </div>
    </section>
  );
}
