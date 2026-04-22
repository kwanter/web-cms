"use client";

import { useState, useCallback } from "react";
import Cropper, { type Area } from "react-easy-crop";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

const ASPECT_OPTIONS = [
  { label: "Bebas", value: undefined },
  { label: "1:1", value: 1 },
  { label: "4:3", value: 4 / 3 },
  { label: "16:9", value: 16 / 9 },
] as const;

interface ImageCropDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  imageSrc: string;
  onCropComplete: (file: File) => void;
}

function getCroppedImage(imageSrc: string, pixelArea: Area): Promise<Blob> {
  const image = new Image();
  image.src = imageSrc;

  return new Promise((resolve, reject) => {
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = pixelArea.width;
      canvas.height = pixelArea.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas context unavailable"));
        return;
      }
      ctx.drawImage(
        image,
        pixelArea.x,
        pixelArea.y,
        pixelArea.width,
        pixelArea.height,
        0,
        0,
        pixelArea.width,
        pixelArea.height,
      );
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Canvas toBlob failed"));
      }, "image/png");
    };
    image.onerror = () => reject(new Error("Image load failed"));
  });
}

export function ImageCropDialog({
  open,
  onOpenChange,
  imageSrc,
  onCropComplete,
}: ImageCropDialogProps) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [aspect, setAspect] = useState<number | undefined>(undefined);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const [cropping, setCropping] = useState(false);

  const handleCropComplete = useCallback((_croppedArea: Area, croppedPixels: Area) => {
    setCroppedAreaPixels(croppedPixels);
  }, []);

  const handleCrop = async () => {
    if (!croppedAreaPixels) return;
    setCropping(true);
    try {
      const blob = await getCroppedImage(imageSrc, croppedAreaPixels);
      const file = new File([blob], "cropped-image.png", { type: "image/png" });
      onCropComplete(file);
      onOpenChange(false);
    } catch {
      // Parent handles errors
    } finally {
      setCropping(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Potong Gambar</DialogTitle>
        </DialogHeader>
        <div className="py-4 space-y-4">
          <div className="relative h-80 bg-black rounded-md overflow-hidden">
            <Cropper
              image={imageSrc}
              crop={crop}
              zoom={zoom}
              aspect={aspect}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={handleCropComplete}
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-4">
              <label className="text-sm font-medium">Zoom</label>
              <input
                type="range"
                min={1}
                max={3}
                step={0.1}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="flex-1"
              />
              <span className="text-sm text-muted-foreground w-12 text-right">
                {zoom.toFixed(1)}x
              </span>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-sm font-medium">Rasio</label>
              {ASPECT_OPTIONS.map((opt) => (
                <Button
                  key={opt.label}
                  type="button"
                  variant={aspect === opt.value ? "default" : "outline"}
                  size="sm"
                  onClick={() => setAspect(opt.value)}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button onClick={handleCrop} disabled={cropping}>
            {cropping ? "Memproses..." : "Potong"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
