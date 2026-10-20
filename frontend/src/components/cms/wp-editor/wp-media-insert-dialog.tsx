"use client";

import { ImageIcon, Upload } from "lucide-react";
import { useRef, useState } from "react";

import { MediaLibraryBrowser } from "@/components/cms/media-library-browser";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useObjectUrlPool } from "@/hooks/use-object-url-pool";
import { adminUploadImage, resolveAdminAssetUrl } from "@/lib/cms-admin-client";

import type { AdminMediaFile } from "@/lib/cms-admin-types";

export type WpImageInsertValue = {
  src: string;
  alt?: string;
  caption?: string;
};

function fileToImageValue(file: AdminMediaFile): WpImageInsertValue {
  return {
    src: resolveAdminAssetUrl(file.url) ?? resolveAdminAssetUrl(file.path) ?? file.url,
    alt: file.alt_text || file.original_name,
  };
}

export function WpMediaInsertDialog({ open, onOpenChange, onInsert, title = "Insert image" }: { open: boolean; onOpenChange: (open: boolean) => void; onInsert: (value: WpImageInsertValue) => void; title?: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [alt, setAlt] = useState("");
  const [caption, setCaption] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The picked file is previewed from a local URL while its request is in
  // flight; only a server URL is ever inserted.
  const [pendingName, setPendingName] = useState<string | null>(null);
  const [pendingPreview, setPendingPreview] = useState<string | null>(null);
  const uploadRequestId = useRef(0);
  const { create: createObjectUrl, revoke: revokeObjectUrl } = useObjectUrlPool();

  /** Drop the in-flight pick (revoking its preview) and invalidate its resolution. */
  const discardPendingUpload = () => {
    uploadRequestId.current += 1;
    revokeObjectUrl(pendingPreview);
    setPendingName(null);
    setPendingPreview(null);
    setUploading(false);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) discardPendingUpload();
    onOpenChange(next);
  };

  const finish = (value: WpImageInsertValue) => {
    onInsert({ ...value, alt: value.alt || alt, caption: caption || value.caption });
    setUrl("");
    setAlt("");
    setCaption("");
    setError(null);
    handleOpenChange(false);
  };

  const handleUpload = async (file?: File) => {
    if (!file) return;
    const requestId = uploadRequestId.current + 1;
    uploadRequestId.current = requestId;
    revokeObjectUrl(pendingPreview);
    const preview = createObjectUrl(file);
    setPendingName(file.name);
    setPendingPreview(preview);
    setUploading(true);
    setError(null);
    try {
      const response = await adminUploadImage(file);
      // A cancelled dialog or a newer selection owns the state now.
      if (uploadRequestId.current !== requestId) return;
      const src = resolveAdminAssetUrl(response.data.url) ?? response.data.url;
      revokeObjectUrl(preview);
      setPendingName(null);
      setPendingPreview(null);
      finish({ src, alt: alt || file.name, caption });
    } catch (caught) {
      if (uploadRequestId.current !== requestId) return;
      setError(caught instanceof Error ? caught.message : "Gagal upload gambar.");
    } finally {
      if (uploadRequestId.current === requestId) setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          <Tabs defaultValue="upload">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="upload">Upload</TabsTrigger>
              <TabsTrigger value="library">Media Library</TabsTrigger>
              <TabsTrigger value="url">URL</TabsTrigger>
            </TabsList>
            <TabsContent value="upload" className="space-y-4 pt-4">
              <div className="rounded-lg border border-dashed p-6 text-center">
                <Upload className="mx-auto mb-2 size-6 text-slate-500" />
                <Input ref={inputRef} accept="image/*" type="file" onChange={(event) => void handleUpload(event.target.files?.[0])} />
              </div>
              {pendingPreview ? (
                <div className="overflow-hidden rounded-lg border bg-slate-50">
                  <img src={pendingPreview} alt="Pratinjau gambar" className="max-h-64 w-full object-contain" />
                  <p className="truncate px-3 py-2 text-xs text-slate-500">{pendingName}</p>
                </div>
              ) : null}
            </TabsContent>
            <TabsContent value="library" className="space-y-4 pt-4">
              <Button type="button" variant="outline" onClick={() => setLibraryOpen(true)}>
                <ImageIcon className="mr-2 size-4" />Pilih dari Media Library
              </Button>
            </TabsContent>
            <TabsContent value="url" className="space-y-4 pt-4">
              <div className="space-y-2">
                <Label>Image URL</Label>
                <Input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://..." />
              </div>
            </TabsContent>
          </Tabs>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Alt text</Label>
              <Input value={alt} onChange={(event) => setAlt(event.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Caption</Label>
              <Input value={caption} onChange={(event) => setCaption(event.target.value)} />
            </div>
          </div>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>Cancel</Button>
            <Button disabled={uploading || !url.trim()} type="button" onClick={() => finish({ src: url.trim(), alt, caption })}>Insert URL</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <MediaLibraryBrowser
        filterType="image"
        open={libraryOpen}
        title="Pilih gambar"
        onOpenChange={setLibraryOpen}
        onSelect={(file) => finish(fileToImageValue(file))}
      />
    </>
  );
}
