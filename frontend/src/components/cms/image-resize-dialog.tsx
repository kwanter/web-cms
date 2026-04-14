"use client";

import { Lock, Unlock } from "lucide-react";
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

const MIN_WIDTH = 50;
const MAX_WIDTH = 800;

interface ImageResizeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentWidth: number;
  currentHeight: number;
  onResize: (width: number, height: number) => void;
}

export function ImageResizeDialog({
  open,
  onOpenChange,
  currentWidth,
  currentHeight,
  onResize,
}: ImageResizeDialogProps) {
  const [width, setWidth] = useState(currentWidth);
  const [height, setHeight] = useState(currentHeight);
  const [locked, setLocked] = useState(true);
  const [error, setError] = useState("");

  const aspectRatio = currentHeight > 0 ? currentWidth / currentHeight : 1;

  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setWidth(currentWidth);
    setHeight(currentHeight);
    setError("");
  }, [currentWidth, currentHeight, open]);

  const handleWidthChange = (value: string) => {
    const w = parseInt(value, 10);
    if (Number.isNaN(w)) return;
    setWidth(w);
    if (locked && w > 0) {
      setHeight(Math.round(w / aspectRatio));
    }
    if (w < MIN_WIDTH || w > MAX_WIDTH) {
      setError(`Lebar harus antara ${MIN_WIDTH}–${MAX_WIDTH}px`);
    } else {
      setError("");
    }
  };

  const handleHeightChange = (value: string) => {
    const h = parseInt(value, 10);
    if (Number.isNaN(h)) return;
    setHeight(h);
    if (locked && h > 0) {
      setWidth(Math.round(h * aspectRatio));
    }
    setError("");
  };

  const handleApply = () => {
    if (width < MIN_WIDTH || width > MAX_WIDTH) return;
    onResize(width, height);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ubah Ukuran Gambar</DialogTitle>
        </DialogHeader>
        <div className="py-4 space-y-4">
          <div className="flex items-end gap-4">
            <div className="flex-1 space-y-2">
              <Label htmlFor="resize-width">Lebar (px)</Label>
              <Input
                id="resize-width"
                type="number"
                min={MIN_WIDTH}
                max={MAX_WIDTH}
                value={width}
                onChange={(e) => handleWidthChange(e.target.value)}
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mb-0.5"
              onClick={() => setLocked(!locked)}
              title={locked ? "Rasio aspek terkunci" : "Rasio aspek tidak terkunci"}
            >
              {locked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
            </Button>
            <div className="flex-1 space-y-2">
              <Label htmlFor="resize-height">Tinggi (px)</Label>
              <Input
                id="resize-height"
                type="number"
                min={1}
                value={height}
                onChange={(e) => handleHeightChange(e.target.value)}
                disabled={locked}
              />
            </div>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button onClick={handleApply} disabled={!!error || width < MIN_WIDTH}>
            Terapkan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
