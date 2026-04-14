"use client";

import { useState, useLayoutEffect } from "react";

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

interface ImageAltDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentAlt: string;
  onSave: (alt: string) => void;
}

export function ImageAltDialog({
  open,
  onOpenChange,
  currentAlt,
  onSave,
}: ImageAltDialogProps) {
  const [alt, setAlt] = useState("");

  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAlt(currentAlt);
  }, [currentAlt]);

  const handleSave = () => {
    onSave(alt);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Teks Alternatif Gambar</DialogTitle>
        </DialogHeader>
        <div className="py-4 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="image-alt-edit">Teks Alternatif</Label>
            <Input
              id="image-alt-edit"
              value={alt}
              onChange={(e) => setAlt(e.target.value)}
              placeholder="Deskripsi gambar untuk aksesibilitas"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSave();
                }
              }}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Biarkan kosong untuk gambar dekoratif. Teks alternatif membantu pembaca layar memahami konten gambar.
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button onClick={handleSave}>Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
