"use client";

import { Lock, Unlock } from "lucide-react";
import { useState, useLayoutEffect, useRef } from "react";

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
  /** Ref to the actual <img> DOM element in the editor — updated synchronously
   *  on every keystroke for zero-lag live preview without touching ProseMirror. */
  previewRef?: React.RefObject<HTMLImageElement | null>;
  /** Called on every keystroke in the width/height inputs for live preview. */
  onPreview?: (width: number, height: number) => void;
  /** Called when user clicks Terapkan (Apply) to commit the final values. */
  onResize: (width: number, height: number) => void;
}

export function ImageResizeDialog({
  open,
  onOpenChange,
  currentWidth,
  currentHeight,
  previewRef,
  onPreview,
  onResize,
}: ImageResizeDialogProps) {
  const [width, setWidth] = useState(currentWidth);
  const [height, setHeight] = useState(currentHeight);
  const [locked, setLocked] = useState(true);
  const [error, setError] = useState("");
  // Stored aspect ratio — preserved across input changes unlike a computed const
  const [aspectRatio, setAspectRatio] = useState(
    currentHeight > 0 ? currentWidth / currentHeight : 1
  );

  // Resolve the correct dimensions to display in the dialog.
  // Priority:
  //  1. currentWidth/currentHeight props  — these are the node's stored attrs,
  //     already correct after a previous resize.
  //  2. DOM natural dimensions (image file pixels) — fallback for images with
  //     no stored attrs, loaded before the resize feature was available.
  //  3. DOM rendered size (getBoundingClientRect) — last fallback.
  useLayoutEffect(() => {
    if (!open) return;

    const el = document.querySelector(
      ".ProseMirror img[src]"
    ) as HTMLImageElement | null;

    // Case 1: node has stored attrs — always prefer these so the dialog matches
    // what the editor already shows (e.g. 500×281 after a previous resize).
    if (currentWidth > 0 && currentHeight > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional dimension sync.
      setWidth(currentWidth);
      setHeight(currentHeight);
      setAspectRatio(currentWidth / currentHeight);
      setError("");
      return;
    }

    // Case 2: no stored attrs — measure from the DOM
    if (!el) return;
    const naturalW = el.naturalWidth;
    const naturalH = el.naturalHeight;
    const renderedW = Math.round(el.getBoundingClientRect().width);
    const renderedH = Math.round(el.getBoundingClientRect().height);
    const w = naturalW > 0 ? naturalW : renderedW;
    const h = naturalH > 0 ? naturalH : renderedH;
    if (w > 0 && h > 0) {
      setWidth(w);
      setHeight(h);
      setAspectRatio(w / h);
    }
    setError("");
  }, [open]);

  /** Directly mutate the <img> DOM element for zero-lag live preview. */
  function applyPreviewToDom(w: number, h: number) {
    if (!previewRef?.current) return;
    previewRef.current.style.width = `${w}px`;
    previewRef.current.style.height = `${h}px`;
  }

  const handleWidthChange = (value: string) => {
    const w = parseInt(value, 10);
    if (Number.isNaN(w)) return;
    const newHeight = locked && w > 0 ? Math.round(w / aspectRatio) : height;
    setWidth(w);
    if (locked && w > 0) setHeight(newHeight);
    if (w < MIN_WIDTH || w > MAX_WIDTH) {
      setError(`Lebar harus antara ${MIN_WIDTH}–${MAX_WIDTH}px`);
    } else {
      setError("");
    }
    // Sync DOM directly for instant visual feedback before React re-renders
    applyPreviewToDom(w, newHeight);
    onPreview?.(w, newHeight);
  };

  const handleHeightChange = (value: string) => {
    const h = parseInt(value, 10);
    if (Number.isNaN(h)) return;
    const newWidth = locked && h > 0 ? Math.round(h * aspectRatio) : width;
    setHeight(h);
    if (locked && h > 0) setWidth(newWidth);
    setError("");
    applyPreviewToDom(newWidth, h);
    onPreview?.(newWidth, h);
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
