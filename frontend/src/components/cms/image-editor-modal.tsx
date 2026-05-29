'use client';

import { RotateCw, FlipHorizontal, FlipVertical, Crop as CropIcon, Download } from 'lucide-react';
import { useState, useRef, useCallback } from 'react';
import ReactCrop, { Crop, PixelCrop } from 'react-image-crop';

import 'react-image-crop/dist/ReactCrop.css';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';


interface ImageEditorModalProps {
  imageFile: File;
  isOpen: boolean;
  onClose: () => void;
  onSave: (editedFile: File) => void;
}

export function ImageEditorModal({
  imageFile,
  isOpen,
  onClose,
  onSave,
}: ImageEditorModalProps) {
  const [activeTab, setActiveTab] = useState<'crop' | 'rotate' | 'adjust'>('crop');
  const [crop, setCrop] = useState<Crop>();
  const [rotation, setRotation] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [isSaving, setIsSaving] = useState(false);

  const imgRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const handleRotate = (degrees: number) => {
    setRotation((prev) => (prev + degrees) % 360);
  };

  const getCroppedImage = useCallback(
    (_image: HTMLImageElement, canvas: HTMLCanvasElement, pixelCrop: PixelCrop) => {
      const croppedCanvas = document.createElement('canvas');
      croppedCanvas.width = pixelCrop.width;
      croppedCanvas.height = pixelCrop.height;
      const croppedCtx = croppedCanvas.getContext('2d');
      if (!croppedCtx) return null;

      croppedCtx.drawImage(
        canvas,
        pixelCrop.x,
        pixelCrop.y,
        pixelCrop.width,
        pixelCrop.height,
        0,
        0,
        pixelCrop.width,
        pixelCrop.height
      );

      return croppedCanvas;
    },
    []
  );

  const handleApplyEdits = useCallback(async () => {
    const image = imgRef.current;
    const canvas = canvasRef.current;
    if (!image || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;

    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    ctx.translate(-canvas.width / 2, -canvas.height / 2);

    ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;

    ctx.drawImage(image, 0, 0);

    let targetCanvas = canvas;

    if (crop && crop.width && crop.height && imgRef.current) {
      const croppedCanvas = getCroppedImage(imgRef.current, canvas, crop as PixelCrop);
      if (croppedCanvas) {
        targetCanvas = croppedCanvas;
      }
    }

    targetCanvas.toBlob(
      (blob) => {
        if (blob) {
          const editedFile = new File([blob], imageFile.name, {
            type: 'image/jpeg',
            lastModified: Date.now(),
          });
          onSave(editedFile);
        }
      },
      'image/jpeg',
      0.9
    );
  }, [
    crop,
    rotation,
    flipH,
    flipV,
    brightness,
    contrast,
    saturation,
    imageFile,
    onSave,
    getCroppedImage,
  ]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      handleApplyEdits();
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>Edit Image</DialogTitle>
        </DialogHeader>

        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as 'crop' | 'rotate' | 'adjust')}
          className="flex-1"
        >
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="crop">
              <CropIcon className="h-4 w-4 mr-2" />
              Crop
            </TabsTrigger>
            <TabsTrigger value="rotate">
              <RotateCw className="h-4 w-4 mr-2" />
              Rotate
            </TabsTrigger>
            <TabsTrigger value="adjust">Adjust</TabsTrigger>
          </TabsList>

          <div className="flex gap-4 mt-4">
            <div className="flex-1 flex items-center justify-center bg-muted rounded-lg p-4 overflow-hidden">
              <ReactCrop crop={crop} onChange={(_, percentCrop) => setCrop(percentCrop)}>
                <img
                  ref={imgRef}
                  src={URL.createObjectURL(imageFile)}
                  alt="Preview"
                  className="max-w-full max-h-[400px] object-contain"
                  style={{
                    transform: `rotate(${rotation}deg) scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1})`,
                    filter: `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`,
                  }}
                />
              </ReactCrop>
            </div>

            <div className="w-64 space-y-4">
              {activeTab === 'crop' && (
                <div>
                  <label className="text-sm font-medium block mb-2">Aspect Ratio</label>
                  <select
                    className="flex w-full border rounded px-3 py-2 text-sm"
                    onChange={(e) => {
                      if (e.target.value === 'free') {
                        setCrop(undefined);
                      }
                    }}
                  >
                    <option value="free">Free</option>
                    <option value="16:9">16:9</option>
                    <option value="4:3">4:3</option>
                    <option value="1:1">1:1</option>
                    <option value="9:16">9:16</option>
                  </select>
                  <p className="text-xs text-muted-foreground mt-2">
                    Click and drag on the image to select crop area
                  </p>
                </div>
              )}

              {activeTab === 'rotate' && (
                <div className="space-y-4">
                  <Button onClick={() => handleRotate(-90)} className="w-full" variant="outline">
                    <RotateCw className="h-4 w-4 mr-2" />
                    Rotate Left
                  </Button>
                  <Button onClick={() => handleRotate(90)} className="w-full" variant="outline">
                    <RotateCw className="h-4 w-4 mr-2" />
                    Rotate Right
                  </Button>
                  <div className="border-t pt-4">
                    <label className="text-sm font-medium block mb-2">Flip</label>
                    <div className="flex gap-2">
                      <Button
                        size="icon"
                        variant={flipH ? 'default' : 'outline'}
                        onClick={() => setFlipH(!flipH)}
                      >
                        <FlipHorizontal className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant={flipV ? 'default' : 'outline'}
                        onClick={() => setFlipV(!flipV)}
                      >
                        <FlipVertical className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'adjust' && (
                <div className="space-y-4">
                  <div>
                    <label className="text-sm font-medium block mb-2">
                      Brightness: {brightness}%
                    </label>
                    <input
                      type="range"
                      min="0"
                      max="200"
                      value={brightness}
                      onChange={(e) => setBrightness(parseInt(e.target.value))}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium block mb-2">
                      Contrast: {contrast}%
                    </label>
                    <input
                      type="range"
                      min="0"
                      max="200"
                      value={contrast}
                      onChange={(e) => setContrast(parseInt(e.target.value))}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium block mb-2">
                      Saturation: {saturation}%
                    </label>
                    <input
                      type="range"
                      min="0"
                      max="200"
                      value={saturation}
                      onChange={(e) => setSaturation(parseInt(e.target.value))}
                      className="w-full"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </Tabs>

        <DialogFooter className="border-t pt-4">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={isSaving}>
            <Download className="h-4 w-4 mr-2" />
            {isSaving ? 'Saving...' : 'Save Changes'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
