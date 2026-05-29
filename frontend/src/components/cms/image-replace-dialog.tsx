"use client";

import { useState, useEffect } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface ImageReplaceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Pre-filled alt text from the existing image — user can change it. */
  currentAlt: string;
  /** Called with the new file and the alt text from the dialog. */
  onReplace: (file: File, alt: string) => void;
}

export function ImageReplaceDialog({
  open,
  onOpenChange,
  currentAlt,
  onReplace,
}: ImageReplaceDialogProps) {
  const [file, setFile] = useState<File | null>(null);
  const [alt, setAlt] = useState("");

  // Sync alt when dialog opens or currentAlt changes
  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional dialog-state sync.
      setFile(null);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional dialog-state sync.
      setAlt(currentAlt ?? "");
    }
  }, [open, currentAlt]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    setFile(f);
    // Auto-fill alt from filename if alt is still the default (pre-fill from current)
    if (f && !alt) {
      setAlt(f.name.replace(/\.[^.]+$/, "").replace(/[-_]/g, " "));
    }
  };

  const handleConfirm = () => {
    if (!file) return;
    onReplace(file, alt);
    onOpenChange(false);
    setFile(null);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ganti Gambar</DialogTitle>
        </DialogHeader>
        <div className="py-4 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="replace-file">Pilih Gambar Baru</Label>
            <Input
              id="replace-file"
              type="file"
              accept="image/jpeg,image/png,image/gif,image/webp"
              onChange={handleFileChange}
            />
            {file && (
              <p className="text-xs text-muted-foreground">
                File dipilih: {file.name}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="replace-alt">Teks Alternatif</Label>
            <Input
              id="replace-alt"
              value={alt}
              onChange={(e) => setAlt(e.target.value)}
              placeholder="Deskripsi gambar untuk aksesibilitas"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button onClick={handleConfirm} disabled={!file}>
            Ganti
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
