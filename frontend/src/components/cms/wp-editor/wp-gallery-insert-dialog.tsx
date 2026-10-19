"use client";

import { ImagePlus, X } from "lucide-react";
import { useRef, useState } from "react";

import { MediaLibraryBrowser } from "@/components/cms/media-library-browser";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { adminUploadImage, resolveAdminAssetUrl } from "@/lib/cms-admin-client";

import type { AdminMediaFile } from "@/lib/cms-admin-types";

export type WpGalleryImage = {
  src: string;
  alt?: string;
};

function fileToGalleryImage(file: AdminMediaFile): WpGalleryImage {
  return {
    src: resolveAdminAssetUrl(file.url) ?? resolveAdminAssetUrl(file.path) ?? file.url,
    alt: file.alt_text || file.original_name,
  };
}

function escapeHtmlAttribute(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("\"", "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function buildGalleryHtml(images: WpGalleryImage[], columns: string): string {
  const safeColumns = ["2", "3", "4"].includes(columns) ? columns : "3";
  const items = images
    .map((image) => `<img src="${escapeHtmlAttribute(image.src)}" alt="${escapeHtmlAttribute(image.alt ?? "")}" />`)
    .join("");
  return `<figure class="wp-block-gallery columns-${safeColumns}">${items}</figure><p></p>`;
}

export function WpGalleryInsertDialog({ open, onOpenChange, onInsert }: { open: boolean; onOpenChange: (open: boolean) => void; onInsert: (html: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [images, setImages] = useState<WpGalleryImage[]>([]);
  const [columns, setColumns] = useState("3");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addImage = (image: WpGalleryImage) => setImages((current) => [...current, image]);

  const handleUploads = async (files?: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    setError(null);
    try {
      const uploaded = await Promise.all(Array.from(files).map(async (file) => {
        const response = await adminUploadImage(file);
        const src = resolveAdminAssetUrl(response.data.url) ?? response.data.url;
        return { src, alt: file.name };
      }));
      setImages((current) => [...current, ...uploaded]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Gagal upload gambar.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const insert = () => {
    if (!images.length) return;
    onInsert(buildGalleryHtml(images, columns));
    setImages([]);
    setColumns("3");
    setError(null);
    onOpenChange(false);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Insert gallery</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={() => setLibraryOpen(true)}>
                  <ImagePlus className="mr-2 size-4" />Tambah dari library
                </Button>
                <Input ref={inputRef} multiple accept="image/*" className="max-w-xs" type="file" onChange={(event) => void handleUploads(event.target.files)} />
              </div>
              <div className="grid min-h-48 grid-cols-3 gap-2 rounded-lg border bg-slate-50 p-3">
                {images.length ? images.map((image, index) => (
                  <div key={`${image.src}-${index}`} className="group relative overflow-hidden rounded-md border bg-white">
                    { }
                    <img src={image.src} alt={image.alt ?? ""} className="aspect-square w-full object-cover" />
                    <button className="absolute right-1 top-1 rounded bg-white/90 p-1 opacity-0 shadow group-hover:opacity-100" type="button" onClick={() => setImages((current) => current.filter((_, i) => i !== index))}>
                      <X className="size-3" />
                    </button>
                  </div>
                )) : <p className="col-span-3 self-center text-center text-sm text-slate-500">Belum ada gambar.</p>}
              </div>
            </div>
            <div className="space-y-2">
              <Label>Columns</Label>
              <Select value={columns} onValueChange={setColumns}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="2">2 columns</SelectItem>
                  <SelectItem value="3">3 columns</SelectItem>
                  <SelectItem value="4">4 columns</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button disabled={uploading || images.length === 0} type="button" onClick={insert}>Insert gallery</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <MediaLibraryBrowser
        filterType="image"
        open={libraryOpen}
        title="Tambah gambar gallery"
        onOpenChange={setLibraryOpen}
        onSelect={(file) => addImage(fileToGalleryImage(file))}
      />
    </>
  );
}
