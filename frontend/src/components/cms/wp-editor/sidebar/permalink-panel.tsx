"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function PermalinkPanel({ slug, onChange }: { slug: string; onChange: (slug: string) => void }) {
  return (
    <section className="space-y-3 border-b p-4">
      <h3 className="text-sm font-semibold">Permalink</h3>
      <div className="space-y-2">
        <Label>Slug</Label>
        <Input value={slug} placeholder="slug-berita" onChange={(event) => onChange(event.target.value)} />
        <p className="text-xs text-slate-500">Slug otomatis dari judul sampai diedit manual.</p>
      </div>
    </section>
  );
}
