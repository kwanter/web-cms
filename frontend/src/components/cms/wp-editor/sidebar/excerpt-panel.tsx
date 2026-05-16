"use client";

import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function ExcerptPanel({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <section className="space-y-3 p-4">
      <h3 className="text-sm font-semibold text-slate-900">Excerpt</h3>
      <div className="space-y-2">
        <Label>Ringkasan</Label>
        <Textarea className="min-h-24" value={value} onChange={(event) => onChange(event.target.value)} />
      </div>
    </section>
  );
}
