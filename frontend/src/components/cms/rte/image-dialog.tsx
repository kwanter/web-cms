"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type ImageInsertTab = "upload" | "library" | "files";

export interface ImageInsertDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  file: File | null;
  onFileChange: (file: File | null) => void;
  alt: string;
  onAltChange: (alt: string) => void;
  uploading: boolean;
  onUpload: () => void;
  onSelectTab: (tab: ImageInsertTab) => void;
}

export function ImageInsertDialog({
  open,
  onOpenChange,
  file,
  onFileChange,
  alt,
  onAltChange,
  uploading,
  onUpload,
  onSelectTab,
}: ImageInsertDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Sisipkan Gambar</DialogTitle>
        </DialogHeader>
        {/* Tab switcher */}
        <div className="flex border-b">
          <button
            type="button"
            onClick={() => onSelectTab("upload")}
            className="flex-1 py-2 text-sm font-medium border-b-2 border-transparent hover:bg-muted/50 transition-colors"
          >
            Unggah
          </button>
          <button
            type="button"
            onClick={() => onSelectTab("library")}
            className="flex-1 py-2 text-sm font-medium border-b-2 border-transparent hover:bg-muted/50 transition-colors"
          >
            Perpustakaan
          </button>
          <button
            type="button"
            onClick={() => onSelectTab("files")}
            className="flex-1 py-2 text-sm font-medium border-b-2 border-transparent hover:bg-muted/50 transition-colors"
          >
            Berkas
          </button>
        </div>
        <div className="py-4 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="image-file">Pilih Gambar</Label>
            <Input
              id="image-file"
              type="file"
              accept="image/jpeg,image/png,image/gif,image/webp"
              onChange={(e) => {
                if (e.target.files?.[0]) {
                  onFileChange(e.target.files[0]);
                }
              }}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="image-alt">Teks Alternatif (opsional)</Label>
            <Input
              id="image-alt"
              value={alt}
              onChange={(e) => onAltChange(e.target.value)}
              placeholder="Deskripsi gambar untuk aksesibilitas"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => { onOpenChange(false); onFileChange(null); onAltChange(""); }}>
            Batal
          </Button>
          <Button onClick={onUpload} disabled={!file || uploading}>
            {uploading ? "Mengunggah..." : "Sisipkan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
