"use client";

import { Upload } from "lucide-react";
import { useRef, useState } from "react";

import { MediaLibraryBrowser } from "@/components/cms/media-library-browser";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAsyncAction } from "@/hooks/use-async-action";
import { adminUploadAttachment } from "@/lib/cms-admin-client";

import type { WpAttachmentInsertValue } from "@/lib/attachment";
import type { AdminMediaFile } from "@/lib/cms-admin-types";

export function fileToAttachmentValue(file: AdminMediaFile): WpAttachmentInsertValue {
  return {
    url: file.url,
    name: file.original_name,
    size: file.size,
    mime_type: file.mime_type,
  };
}

export function WpAttachmentInsertDialog({ open, onOpenChange, onInsert }: { open: boolean; onOpenChange: (open: boolean) => void; onInsert: (value: WpAttachmentInsertValue) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  // One upload at a time: start() refuses a second run synchronously, so a
  // file picked while the first upload is in flight cannot start a parallel
  // request. `uploading`/`error` are projections of that machine.
  const { state: upload, start, succeed, fail, reset } = useAsyncAction();
  const uploading = upload.status === "pending";
  const error = upload.status === "failed" ? upload.message : null;
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryType, setLibraryType] = useState<"document" | "video">("document");

  const finish = (value: WpAttachmentInsertValue) => {
    onInsert(value);
    setUrl("");
    setName("");
    reset();
    onOpenChange(false);
  };

  const handleUpload = async (file?: File) => {
    if (!file) return;
    if (!start()) return;
    try {
      const uploaded = await adminUploadAttachment(file);
      succeed();
      finish(uploaded);
    } catch (caught) {
      fail(caught instanceof Error ? caught.message : "Gagal mengunggah berkas.");
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Sisipkan file</DialogTitle>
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
                <Input
                  ref={inputRef}
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                  type="file"
                  aria-label="Pilih berkas"
                  disabled={uploading}
                  onChange={(event) => void handleUpload(event.target.files?.[0])}
                />
                <p className="mt-2 text-xs text-slate-500">PDF, Word, Excel, PowerPoint — maksimal 50 MB.</p>
              </div>
            </TabsContent>
            <TabsContent value="library" className="space-y-4 pt-4">
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant={libraryType === "document" ? "default" : "outline"}
                  onClick={() => setLibraryType("document")}
                >
                  Berkas &amp; Audio
                </Button>
                <Button
                  type="button"
                  variant={libraryType === "video" ? "default" : "outline"}
                  onClick={() => setLibraryType("video")}
                >
                  Video
                </Button>
              </div>
              <Button type="button" variant="outline" onClick={() => setLibraryOpen(true)}>
                Pilih dari Media Library
              </Button>
            </TabsContent>
            <TabsContent value="url" className="space-y-4 pt-4">
              <div className="space-y-2">
                <Label htmlFor="wp-attachment-url">URL berkas</Label>
                <Input id="wp-attachment-url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://..." />
              </div>
              <div className="space-y-2">
                <Label htmlFor="wp-attachment-name">Nama berkas</Label>
                <Input id="wp-attachment-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Laporan 2026.pdf" />
              </div>
            </TabsContent>
          </Tabs>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button disabled={uploading || !url.trim()} type="button" onClick={() => finish({ url: url.trim(), name: name.trim() || url.trim().split("/").pop() || "berkas" })}>Sisipkan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <MediaLibraryBrowser
        filterType={libraryType}
        open={libraryOpen}
        title="Pilih berkas"
        onOpenChange={setLibraryOpen}
        onSelect={(file) => finish(fileToAttachmentValue(file))}
      />
    </>
  );
}
