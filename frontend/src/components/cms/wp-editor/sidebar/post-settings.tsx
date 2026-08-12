"use client";

import { FeaturedImagePanel } from "@/components/cms/wp-editor/sidebar/featured-image-panel";
import { WP_POST_CATEGORY_OPTIONS } from "@/components/cms/wp-editor/wp-editor-types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import type { WpEditorDocument } from "@/components/cms/wp-editor/wp-editor-types";

export function PostSettings({ document, onChange }: { document: WpEditorDocument; onChange: (patch: Partial<WpEditorDocument>) => void }) {
  return (
    <>
      <section className="space-y-3 p-4">
        <h3 className="text-sm font-semibold text-slate-900">Post settings</h3>
        <div className="space-y-2">
          <Label>Kategori</Label>
          <Select value={document.typeCategory || "berita"} onValueChange={(typeCategory) => onChange({ typeCategory })}>
            <SelectTrigger>
              <SelectValue placeholder="Pilih kategori" />
            </SelectTrigger>
            <SelectContent>
              {WP_POST_CATEGORY_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Video URL</Label>
          <Input value={document.videoUrl ?? ""} onChange={(event) => onChange({ videoUrl: event.target.value || null })} />
        </div>
        <div className="space-y-2">
          <Label>Kategori tambahan</Label>
          <Input
            value={document.categories.join(", ")}
            onChange={(event) => onChange({ categories: event.target.value.split(",").map((s) => s.trim()).filter(Boolean) })}
            placeholder="Pisahkan dengan koma"
          />
        </div>
        <div className="space-y-2">
          <Label>Tag</Label>
          <Input
            value={document.tags.join(", ")}
            onChange={(event) => onChange({ tags: event.target.value.split(",").map((s) => s.trim()).filter(Boolean) })}
            placeholder="Pisahkan dengan koma"
          />
        </div>
      </section>
      <FeaturedImagePanel value={document.featuredImagePath} onChange={(featuredImagePath) => onChange({ featuredImagePath })} />
    </>
  );
}
