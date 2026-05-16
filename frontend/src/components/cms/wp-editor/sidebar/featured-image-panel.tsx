"use client";

import { ImageIcon, X } from "lucide-react";
import { useState } from "react";

import { MediaLibraryBrowser } from "@/components/cms/media-library-browser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resolveAdminAssetUrl } from "@/lib/cms-admin-client";

export function FeaturedImagePanel({ value, onChange }: { value: string | null; onChange: (value: string | null) => void }) {
  const [libraryOpen, setLibraryOpen] = useState(false);
  const previewUrl = resolveAdminAssetUrl(value) ?? value;

  return (
    <section className="space-y-3 p-4">
      <h3 className="text-sm font-semibold text-slate-900">Featured image</h3>
      {previewUrl ? (
        <div className="relative overflow-hidden rounded-md border bg-slate-50">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={previewUrl} alt="Featured" className="aspect-video w-full object-cover" />
          <Button className="absolute right-2 top-2" size="icon" type="button" variant="secondary" onClick={() => onChange(null)}>
            <X className="size-4" />
          </Button>
        </div>
      ) : (
        <div className="rounded-md border border-dashed p-4 text-center text-sm text-slate-500">
          <ImageIcon className="mx-auto mb-2 size-6" />
          Belum ada featured image.
        </div>
      )}
      <div className="flex gap-2">
        <Button className="flex-1" type="button" variant="outline" onClick={() => setLibraryOpen(true)}>Pilih dari Media Library</Button>
        {value ? <Button type="button" variant="ghost" onClick={() => onChange(null)}>Hapus</Button> : null}
      </div>
      <div className="space-y-2">
        <Label>Manual path / URL</Label>
        <Input value={value ?? ""} onChange={(event) => onChange(event.target.value || null)} />
      </div>
      <MediaLibraryBrowser
        filterType="image"
        open={libraryOpen}
        title="Pilih featured image"
        onOpenChange={setLibraryOpen}
        onSelect={(file) => onChange(file.path || file.url)}
      />
    </section>
  );
}
