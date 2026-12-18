"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, Suspense } from "react";

import { MediaLibraryBrowser } from "@/components/cms/media-library-browser";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { useAsyncAction } from "@/hooks/use-async-action";
import { useObjectUrlPool } from "@/hooks/use-object-url-pool";
import {
  adminFormRequest,
  adminRequest,
  CHUNK_UPLOAD_THRESHOLD_BYTES,
  MAX_MEDIA_UPLOAD_BYTES,
  uploadFileChunked,
} from "@/lib/cms-admin-client";

import type { AdminMediaFile } from "@/lib/cms-admin-types";


type SelectedFile = {
  file: File;
  /** Local blob URL for disk picks, server URL for library picks. */
  preview: string;
  isLibraryFile?: boolean;
  mediaFileId?: number;
};

function GalleryBatchEditor() {
  const router = useRouter();
  const [selectedFiles, setSelectedFiles] = useState<SelectedFile[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);
  // One batch at a time: start() refuses a second run synchronously, so a
  // double click cannot post the same files twice. `uploading`/`error` are
  // projections of that machine.
  const { state: submit, start, succeed, fail } = useAsyncAction();
  const uploading = submit.status === "pending";
  const error = submit.status === "failed" ? submit.message : null;
  const [fileInputKey, setFileInputKey] = useState(0);
  const [libraryBrowserOpen, setLibraryBrowserOpen] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{
    current: number;
    total: number;
    percent: number;
  } | null>(null);
  // Server URLs are not pool URLs, so `revokeObjectUrl` leaves library picks
  // untouched; unmounting releases whatever local previews are still held.
  const { create: createObjectUrl, revoke: revokeObjectUrl } = useObjectUrlPool();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const newSelected: SelectedFile[] = files.map((file) => ({
      file,
      preview: file.type.startsWith("image/")
        ? createObjectUrl(file) ?? ""
        : "",
    }));

    setSelectedFiles((prev) => [...prev, ...newSelected]);
    // Reset input so the same files can be re-selected if needed
    e.target.value = "";
  };

  const removeFile = (index: number) => {
    // Revoke outside the state updater so the updater stays pure.
    revokeObjectUrl(selectedFiles[index]?.preview);
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleLibrarySelect = (mediaFile: AdminMediaFile) => {
    setSelectedFiles((prev) => [
      ...prev,
      {
        file: new File([], mediaFile.original_name, { type: mediaFile.mime_type ?? "" }),
        preview: mediaFile.url,
        isLibraryFile: true,
        mediaFileId: mediaFile.id,
      },
    ]);
  };

  const handleSubmit = async () => {
    if (selectedFiles.length === 0) {
      fail("Pilih setidaknya satu file untuk diunggah");
      return;
    }
    if (selectedFiles.length > 20) {
      fail("Maksimum 20 file sekaligus");
      return;
    }
    for (const item of selectedFiles) {
      if (!item.isLibraryFile && item.file.size > MAX_MEDIA_UPLOAD_BYTES) {
        fail(`Ukuran berkas ${item.file.name} melebihi batas maksimal 100 MB.`);
        return;
      }
    }
    if (!title.trim()) {
      fail("Judul harus diisi");
      return;
    }

    if (!start()) return;

    const libraryFiles = selectedFiles.filter((f) => f.isLibraryFile);
    const uploadFiles = selectedFiles.filter((f) => !f.isLibraryFile);

    try {
      // Handle library files via individual POST with media_file_id
      if (libraryFiles.length > 0) {
        for (let i = 0; i < libraryFiles.length; i++) {
          const item = libraryFiles[i];
          const itemTitle = libraryFiles.length === 1 ? title.trim() : `${title.trim()} ${i + 1}`;
          await adminRequest(`admin/gallery`, {
            method: "POST",
            body: {
              title: itemTitle,
              description: description.trim() || undefined,
              media_type: item.file.type.startsWith("video/") ? "video_upload" : "image",
              media_file_id: item.mediaFileId,
              is_active: isActive ? 1 : 0,
            },
          });
        }
      }

      // Handle upload files via direct batch for small payloads, or sequential chunked upload above 4 MiB
      if (uploadFiles.length > 0) {
        const totalUploadBytes = uploadFiles.reduce((sum, item) => sum + item.file.size, 0);
        if (totalUploadBytes <= CHUNK_UPLOAD_THRESHOLD_BYTES) {
          const formData = new FormData();
          uploadFiles.forEach(({ file }) => formData.append("files[]", file));
          formData.append("title", title.trim());
          if (description.trim()) formData.append("description", description.trim());
          formData.append("is_active", isActive ? "1" : "0");

          await adminFormRequest("admin/gallery/batch", { method: "POST", formData });
        } else {
          for (let i = 0; i < uploadFiles.length; i++) {
            const item = uploadFiles[i];
            setBatchProgress({ current: i + 1, total: uploadFiles.length, percent: 0 });
            const uploaded = await uploadFileChunked(item.file, {
              context: "gallery_batch",
              onProgress: (pct) =>
                setBatchProgress({ current: i + 1, total: uploadFiles.length, percent: pct }),
            });
            const itemTitle =
              uploadFiles.length === 1 ? title.trim() : `${title.trim()} (${i + 1})`;
            await adminRequest("admin/gallery", {
              method: "POST",
              body: {
                title: itemTitle,
                description: description.trim() || undefined,
                media_type: uploaded.mime_type?.startsWith("video/") ? "video_upload" : "image",
                media_file_id: uploaded.id,
                is_active: isActive ? 1 : 0,
              },
            });
          }
        }
      }

      succeed();
      router.push("/cms/dashboard/gallery");
    } catch (err) {
      fail(err instanceof Error ? err.message : "Gagal mengunggah");
    } finally {
      setBatchProgress(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tambah Beberapa Galeri</h1>
          <p className="text-sm text-muted-foreground">
            Unggah beberapa gambar/video sekaligus
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => router.push("/cms/dashboard/gallery")}>
            Batal
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={uploading || selectedFiles.length === 0}
          >
            {uploading ? "Mengunggah..." : `Simpan ${selectedFiles.length > 0 ? `(${selectedFiles.length})` : ""}`}
          </Button>
        </div>
      </div>

      {error && (
        <Card className="border-destructive">
          <CardContent className="pt-6">
            <p className="text-destructive text-sm">{error}</p>
          </CardContent>
        </Card>
      )}

      {uploading && batchProgress !== null && (
        <Card>
          <CardContent className="pt-6 space-y-2">
            <Progress value={batchProgress.percent} />
            <p className="text-xs text-muted-foreground">
              Mengunggah berkas {batchProgress.current} dari {batchProgress.total} ({batchProgress.percent}%)
            </p>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        {/* File selection */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">File yang Dipilih</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {selectedFiles.length > 0 ? (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                {selectedFiles.map((item, index) => (
                  <div
                    key={index}
                    className="relative group aspect-square rounded-md overflow-hidden border bg-muted"
                  >
                    {item.preview ? (
                      <Image
                        src={item.preview}
                        alt={item.file.name}
                        fill
                        className="object-cover"
                        sizes="120px"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <span className="text-xs text-muted-foreground">
                          {item.file.type.startsWith("video/") ? "Video" : item.file.type}
                        </span>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => removeFile(index)}
                      className="absolute top-1 right-1 w-5 h-5 bg-destructive text-destructive-foreground rounded-full opacity-0 group-hover:opacity-100 transition-opacity text-xs font-bold flex items-center justify-center"
                      title="Hapus"
                    >
                      ×
                    </button>
                    <span className="absolute bottom-1 left-1 right-1 text-[10px] truncate text-white bg-black/60 px-1">
                      {item.file.name}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground text-center py-8">
                Belum ada file dipilih
              </p>
            )}

            <div className="space-y-2">
              <Label htmlFor="add-files">Tambah File</Label>
              <div className="flex gap-2">
                <Input
                  key={fileInputKey}
                  id="add-files"
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  onChange={handleFileChange}
                  className="cursor-pointer flex-1"
                />
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => setLibraryBrowserOpen(true)}
                >
                  Tambah dari Perpustakaan
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Maksimum 20 file sekaligus, hingga 100 MB per file. Format: JPG, PNG, GIF, WebP, MP4, WebM, MOV
              </p>
            </div>

            {selectedFiles.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  selectedFiles.forEach((f) => revokeObjectUrl(f.preview));
                  setSelectedFiles([]);
                  setFileInputKey((k) => k + 1);
                }}
              >
                Hapus Semua
              </Button>
            )}
          </CardContent>
        </Card>

        {/* Shared metadata */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Metadata (untuk semua file)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="batch-title">
                Judul <span className="text-destructive">*</span>
              </Label>
              <Input
                id="batch-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Judul dasar untuk semua item"
              />
              <p className="text-xs text-muted-foreground">
                Nomor akan ditambahkan otomatis untuk item kedua dan seterusnya
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="batch-description">Deskripsi</Label>
              <Textarea
                id="batch-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder="Deskripsi yang sama untuk semua item (opsional)"
              />
            </div>

            <div className="flex items-center justify-between">
              <Label htmlFor="batch-active">Aktifkan</Label>
              <button
                id="batch-active"
                type="button"
                onClick={() => setIsActive((v) => !v)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                  isActive ? "bg-primary" : "bg-muted"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                    isActive ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          </CardContent>
        </Card>
      </div>

      <MediaLibraryBrowser
        open={libraryBrowserOpen}
        onOpenChange={setLibraryBrowserOpen}
        onSelect={handleLibrarySelect}
        filterType="all"
        title="Pilih Berkas untuk Galeri"
      />
    </div>
  );
}

export default function GalleryBatchUploadPage() {
  return (
    <Suspense>
      <GalleryBatchEditor />
    </Suspense>
  );
}
