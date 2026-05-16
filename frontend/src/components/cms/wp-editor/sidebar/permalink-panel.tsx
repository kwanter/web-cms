"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function PermalinkPanel({ slug, onChange }: { slug: string; onChange: (slug: string) => void }) {
  return (
    <section className="space-y-3 p-4">
      <h3 className="text-sm font-semibold text-slate-900">Permalink</h3>
      <div className="space-y-2">
        <Label>Slug</Label>
        <Input className="font-mono text-xs" value={slug} placeholder="slug-berita" title={slug} onChange={(event) => onChange(event.target.value)} />
        <p className="text-xs text-slate-500">Slug otomatis dari judul sampai diedit manual.</p>
      </div>
    </section>
  );
}
