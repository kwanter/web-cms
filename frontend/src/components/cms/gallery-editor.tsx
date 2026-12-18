"use client";

import { useRouter } from "next/navigation";
import { useState, useEffect, useRef } from "react";

import { useFormDirty } from "@/components/cms/editor-dirty";
import { MediaLibraryBrowser } from "@/components/cms/media-library-browser";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useObjectUrlPool } from "@/hooks/use-object-url-pool";
import { useResourceForm } from "@/hooks/use-resource-form";
import {
  adminCreate,
  adminFormRequest,
  adminShow,
  adminUpdate,
  CHUNK_UPLOAD_THRESHOLD_BYTES,
  MAX_MEDIA_UPLOAD_BYTES,
  resolveAdminAssetUrl,
  uploadFileChunked,
  ValidationError,
} from "@/lib/cms-admin-client";
import { youtubePlayerUrl } from "@/lib/embed-hosts";
import { captureVideoPoster } from "@/lib/video-poster";

import type {
  AdminGalleryItem,
  AdminGalleryFormData,
  AdminResourceResponse,
  AdminMediaFile,
} from "@/lib/cms-admin-types";


type MediaType = "image" | "video_upload" | "youtube_embed";

const MEDIA_TYPE_OPTIONS: { value: MediaType; label: string }[] = [
  { value: "image", label: "Gambar" },
  { value: "video_upload", label: "Unggah Video" },
  { value: "youtube_embed", label: "YouTube Embed" },
];

const EMPTY_FORM: AdminGalleryFormData = {
  title: "",
  media_type: "image",
  embed_url: "",
  is_active: true,
  sort_order: 0,
};

type GalleryEditorProps = {
  galleryId?: number;
};

export default function GalleryEditor({ galleryId }: GalleryEditorProps) {
  const router = useRouter();
  const isEditing = !!galleryId;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const posterRequestId = useRef(0);

  const [currentFile, setCurrentFile] = useState<File | null>(null);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [thumbnailPreviewUrl, setThumbnailPreviewUrl] = useState<string | null>(null);
  const [posterCaptureError, setPosterCaptureError] = useState<string | null>(null);
  const [posterCapturing, setPosterCapturing] = useState(false);
  const [existingVideoHasPoster, setExistingVideoHasPoster] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [libraryBrowserOpen, setLibraryBrowserOpen] = useState(false);
  const [existingFileUrl, setExistingFileUrl] = useState<string | null>(null);
  const [existingMediaFileId, setExistingMediaFileId] = useState<number | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const { create: createObjectUrl, revoke: revokeObjectUrl } = useObjectUrlPool();

  const { form, setForm, loading, saving, error, setError, submit } =
    useResourceForm<AdminGalleryFormData>({
      initial: EMPTY_FORM,
      load: galleryId
        ? () =>
            adminShow<AdminResourceResponse<AdminGalleryItem>>(
              "admin/gallery",
              galleryId,
            ).then((res) => {
              const item = res.data;

              // Set preview for existing images/videos (fallback to file_path when no thumbnail)
              const mediaPath = item.thumbnail_path ?? item.file_path;
              if (
                mediaPath &&
                (item.media_type === "image" ||
                  item.media_type === "video_upload")
              ) {
                setPreviewUrl(resolveAdminAssetUrl(mediaPath));
              }
              setExistingVideoHasPoster(
                item.media_type === "video_upload" && Boolean(item.thumbnail_path),
              );

              return {
                title: item.title,
                media_type: item.media_type,
                video_category: item.video_category,
                embed_url: item.embed_url ?? "",
                is_active: item.is_active,
                sort_order: item.sort_order,
              };
            })
        : undefined,
      loadKey: galleryId,
      loadErrorMessage: "Gagal memuat galeri",
      successPath: "/cms/dashboard/gallery",
      mapSaveError: (err) => {
        if (err instanceof ValidationError) {
          const details = Object.values(err.fieldErrors).flat().join(", ");
          return details || "Validasi gagal";
        }
        return err instanceof Error ? err.message : "Gagal menyimpan";
      },
    });

  useFormDirty(
    { ...form, mediaFile: currentFile?.name ?? existingMediaFileId ?? null },
    isEditing ? !loading : true,
  );

  // Clean up preview URL on unmount
  useEffect(() => {
    return () => {
      revokeObjectUrl(previewUrl);
    };
  }, [previewUrl, revokeObjectUrl]);

  useEffect(() => {
    return () => {
      revokeObjectUrl(thumbnailPreviewUrl);
    };
  }, [thumbnailPreviewUrl, revokeObjectUrl]);

  const handleMediaTypeChange = (type: MediaType) => {
    setForm((prev) => ({
      ...prev,
      media_type: type,
      video_category: type === "image" ? null : prev.video_category,
      // Clear embed_url when switching away from youtube
      embed_url: type !== "youtube_embed" ? "" : prev.embed_url,
    }));
    setCurrentFile(null);
    setThumbnailFile(null);
    setPosterCaptureError(null);
    setPosterCapturing(false);
    setExistingVideoHasPoster(false);
    posterRequestId.current += 1;
    setThumbnailPreviewUrl(null);
    setPreviewUrl(null);
    setExistingFileUrl(null);
    setExistingMediaFileId(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const requestId = ++posterRequestId.current;
    setCurrentFile(file);
    setExistingFileUrl(null);
    setPosterCaptureError(null);
    setPosterCapturing(false);
    setExistingVideoHasPoster(false);

    if (file.type.startsWith("image/")) {
      const url = createObjectUrl(file);
      setPreviewUrl(url);
      setThumbnailFile(null);
      setThumbnailPreviewUrl(null);
    } else {
      setPreviewUrl(null);
      setThumbnailFile(null);
      setThumbnailPreviewUrl(null);
      setPosterCapturing(true);
      void captureVideoPoster(file)
        .then((poster) => {
          if (posterRequestId.current !== requestId) return;
          setThumbnailFile(poster);
          setThumbnailPreviewUrl(createObjectUrl(poster));
        })
        .catch((cause: unknown) => {
          if (posterRequestId.current !== requestId) return;
          setPosterCaptureError(
            cause instanceof Error ? cause.message : "Frame video tidak dapat dibaca.",
          );
        })
        .finally(() => {
          if (posterRequestId.current === requestId) setPosterCapturing(false);
        });
    }
  };

  const handleThumbnailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    posterRequestId.current += 1;
    setPosterCapturing(false);
    setThumbnailFile(file);
    setPosterCaptureError(null);
    setThumbnailPreviewUrl(createObjectUrl(file));
  };

  const handleLibrarySelect = (mediaFile: AdminMediaFile) => {
    posterRequestId.current += 1;
    setCurrentFile(null);
    setExistingMediaFileId(mediaFile.id);
    setExistingFileUrl(mediaFile.url);
    if (mediaFile.mime_type?.startsWith("image/")) {
      setPreviewUrl(mediaFile.url);
    } else {
      setPreviewUrl(null);
    }
    setThumbnailFile(null);
    setThumbnailPreviewUrl(null);
    setPosterCaptureError(null);
    setPosterCapturing(false);
    setExistingVideoHasPoster(false);
  };

  const handleSave = async () => {
    if (!form.title.trim()) {
      setError("Judul harus diisi");
      return;
    }

    if (form.media_type === "youtube_embed" && form.video_category && !youtubePlayerUrl(form.embed_url ?? null)) {
      setError("Masukkan tautan video YouTube yang valid.");
      return;
    }

    if (form.media_type === "youtube_embed" && !form.embed_url?.trim()) {
      setError("URL YouTube harus diisi untuk tipe YouTube Embed");
      return;
    }

    if (
      form.media_type === "video_upload" &&
      !thumbnailFile &&
      !existingVideoHasPoster
    ) {
      setError("Poster wajib dipilih untuk video ini.");
      return;
    }

    if (posterCapturing) {
      setError("Pembuatan poster video masih berlangsung.");
      return;
    }

    if (
      currentFile &&
      (form.media_type === "image" || form.media_type === "video_upload") &&
      currentFile.size > MAX_MEDIA_UPLOAD_BYTES
    ) {
      setError("Ukuran berkas melebihi batas maksimal 100 MB.");
      return;
    }

    await submit(async () => {
      const shouldChunkUpload =
        currentFile !== null &&
        (form.media_type === "image" || form.media_type === "video_upload") &&
        currentFile.size > CHUNK_UPLOAD_THRESHOLD_BYTES;

      if (shouldChunkUpload) {
        setUploadProgress(0);
        try {
          const uploaded = await uploadFileChunked(currentFile, {
            context: "gallery",
            onProgress: (pct) => setUploadProgress(pct),
          });

          if (thumbnailFile) {
            const formData = new FormData();
            formData.append("title", form.title);
            formData.append("media_type", form.media_type);
            formData.append("video_category", form.video_category ?? "");
            if (form.embed_url) formData.append("embed_url", form.embed_url);
            formData.append("is_active", form.is_active ? "1" : "0");
            formData.append("sort_order", String(form.sort_order ?? 0));
            formData.append("media_file_id", String(uploaded.id));
            formData.append("thumbnail_file", thumbnailFile);

            await adminFormRequest(
              `admin/gallery${isEditing ? `/${galleryId}` : ""}`,
              { method: isEditing ? "PUT" : "POST", formData },
            );
          } else {
            const payload = { ...form, media_file_id: uploaded.id };
            if (isEditing) {
              await adminUpdate("admin/gallery", galleryId!, payload);
            } else {
              await adminCreate("admin/gallery", payload);
            }
          }
        } finally {
          setUploadProgress(null);
        }
      } else if (
        (currentFile && (form.media_type === "image" || form.media_type === "video_upload")) ||
        thumbnailFile
      ) {
        // File upload: FormData via the shared adminFormRequest funnel — CSRF
        // refresh, _method spoofing for PUT, and error taxonomy handled centrally.
        const formData = new FormData();
        formData.append("title", form.title);
        formData.append("media_type", form.media_type);
        formData.append("video_category", form.video_category ?? "");
        if (form.embed_url) formData.append("embed_url", form.embed_url);
        // Laravel boolean validation accepts integer 1/0 natively
        formData.append("is_active", form.is_active ? "1" : "0");
        formData.append("sort_order", String(form.sort_order ?? 0));
        if (currentFile) formData.append("file", currentFile);
        if (thumbnailFile) formData.append("thumbnail_file", thumbnailFile);
        if (existingMediaFileId) {
          formData.append("media_file_id", String(existingMediaFileId));
        }

        await adminFormRequest(
          `admin/gallery${isEditing ? `/${galleryId}` : ""}`,
          { method: isEditing ? "PUT" : "POST", formData },
        );
      } else if (existingMediaFileId && (form.media_type === "image" || form.media_type === "video_upload")) {
        // Library file — JSON payload with media_file_id
        const payload = { ...form, media_file_id: existingMediaFileId };
        if (isEditing) {
          await adminUpdate("admin/gallery", galleryId!, payload);
        } else {
          await adminCreate("admin/gallery", payload);
        }
      } else {
        // No file — JSON payload via adminRequest (handles CSRF + ValidationError automatically)
        if (isEditing) {
          await adminUpdate("admin/gallery", galleryId!, form);
        } else {
          await adminCreate("admin/gallery", form);
        }
      }
    });
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-full bg-muted animate-pulse rounded" />
        <div className="h-64 w-full bg-muted animate-pulse rounded" />
      </div>
    );
  }

  const showEmbedField = form.media_type === "youtube_embed";
  const showFileUpload = form.media_type === "image" || form.media_type === "video_upload";
  const canShowPreview = previewUrl || existingFileUrl || (form.media_type === "image" && !currentFile);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {isEditing ? "Edit Galeri" : "Tambah Galeri Baru"}
          </h1>
          {isEditing && (
            <p className="text-sm text-muted-foreground">
              Mengedit item galeri yang sudah ada
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => router.push("/cms/dashboard/gallery")}
          >
            Batal
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? "Menyimpan..." : "Simpan"}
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

      <div className="grid gap-6 lg:grid-cols-[1fr_350px]">
        {/* Main content */}
        <Card>
          <CardContent className="space-y-4 pt-6">
            <div className="space-y-2">
              <Label htmlFor="title">Judul</Label>
              <Input
                id="title"
                value={form.title}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, title: e.target.value }))
                }
                placeholder="Masukkan judul galeri"
              />
            </div>

            <Separator />

            {/* Media type selection */}
            <div className="space-y-2">
              <Label>Tipe Media</Label>
              <Select
                value={form.media_type}
                onValueChange={(val) =>
                  handleMediaTypeChange(val as MediaType)
                }
              >
                <SelectTrigger aria-label="Tipe Media">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MEDIA_TYPE_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {form.media_type !== "image" && (
              <div className="space-y-2">
                <Label htmlFor="video_category">Kategori video beranda</Label>
                <select
                  id="video_category"
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={form.video_category ?? ""}
                  onChange={(event) => {
                    const value = event.target.value;
                    setForm((prev) => ({
                      ...prev,
                      video_category: value === "ptsp" || value === "zona_integritas" ? value : null,
                    }));
                  }}
                >
                  <option value="">Tidak ditampilkan di beranda</option>
                  <option value="ptsp">Video PTSP</option>
                  <option value="zona_integritas">Video Pembangunan Zona Integritas</option>
                </select>
                <p className="text-xs text-muted-foreground">
                  Beranda menampilkan satu video aktif per kategori sesuai urutan Galeri.
                </p>
              </div>
            )}

            {/* YouTube embed URL */}
            {showEmbedField && (
              <div className="space-y-2">
                <Label htmlFor="embed_url">URL YouTube</Label>
                <Input
                  id="embed_url"
                  value={form.embed_url ?? ""}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      embed_url: e.target.value,
                    }))
                  }
                  placeholder="https://www.youtube.com/watch?v=..."
                />
                <p className="text-xs text-muted-foreground">
                  Masukkan URL video YouTube untuk disematkan
                </p>
              </div>
            )}

            {/* File upload */}
            {showFileUpload && (
              <div className="space-y-2">
                <Label htmlFor="file">
                  {form.media_type === "image" ? "Gambar" : "Video"}
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="file"
                    ref={fileInputRef}
                    type="file"
                    accept={
                      form.media_type === "image"
                        ? "image/*"
                        : "video/*"
                    }
                    onChange={handleFileChange}
                    className="flex-1"
                  />
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() => setLibraryBrowserOpen(true)}
                  >
                    Pilih dari Perpustakaan
                  </Button>
                </div>
                {currentFile && (
                  <p className="text-xs text-muted-foreground">
                    File dipilih: {currentFile.name}
                  </p>
                )}
                {saving && uploadProgress !== null && (
                  <div className="space-y-1">
                    <Progress value={uploadProgress} />
                    <p className="text-xs text-muted-foreground">
                      Mengunggah berkas... {uploadProgress}%
                    </p>
                  </div>
                )}
                {form.media_type === "image" && (
                  <p className="text-xs text-muted-foreground">
                    Ukuran maksimum: 100 MB. Format yang didukung: JPG, PNG, GIF, WebP
                  </p>
                )}
                {form.media_type === "video_upload" && (
                  <>
                    <p className="text-xs text-muted-foreground">
                      Ukuran maksimum: 100 MB. Format yang didukung: MP4, WebM
                    </p>
                    <div className="space-y-2">
                      <Label htmlFor="poster">Poster</Label>
                      <Input
                        id="poster"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleThumbnailChange}
                      />
                      {posterCapturing && (
                        <p className="text-xs text-muted-foreground">
                          Membuat poster dari frame video…
                        </p>
                      )}
                      {posterCaptureError && (
                        <p className="text-xs text-destructive">
                          Poster gagal dibuat. Pilih poster gambar secara manual.
                        </p>
                      )}
                      {thumbnailPreviewUrl && (
                        <img
                          src={thumbnailPreviewUrl}
                          alt="Pratinjau poster"
                          className="aspect-video w-full rounded-md object-cover"
                        />
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Sidebar settings */}
        <div className="space-y-4">
          {/* Preview card */}
          {canShowPreview && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Pratinjau</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="aspect-video bg-muted rounded-md overflow-hidden">
                  {previewUrl ? (
                    form.media_type === "video_upload" ? (
                      <video
                        src={previewUrl}
                        controls
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        src={previewUrl}
                        alt="Preview"
                        className="w-full h-full object-cover"
                      />
                    )
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                      <svg
                        className="w-12 h-12"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={1.5}
                          d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                        />
                      </svg>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Settings card */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Pengaturan</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <Label htmlFor="is_active">Aktif</Label>
                <button
                  id="is_active"
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      is_active: !prev.is_active,
                    }))
                  }
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                    form.is_active
                      ? "bg-primary"
                      : "bg-muted"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      form.is_active ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              <div className="space-y-2">
                <Label htmlFor="sort_order">Urutan</Label>
                <Input
                  id="sort_order"
                  type="number"
                  min={0}
                  value={form.sort_order ?? 0}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      sort_order: parseInt(e.target.value) || 0,
                    }))
                  }
                />
                <p className="text-xs text-muted-foreground">
                  Angka lebih kecil muncul lebih dulu
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <MediaLibraryBrowser
        open={libraryBrowserOpen}
        onOpenChange={setLibraryBrowserOpen}
        onSelect={handleLibrarySelect}
        filterType={form.media_type === "image" ? "image" : "video"}
        title="Pilih dari Perpustakaan"
      />
    </div>
  );
}
