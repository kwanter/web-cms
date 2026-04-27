"use client";

import { useRouter } from "next/navigation";
import { useState, useEffect, useRef } from "react";

import { MediaLibraryBrowser } from "@/components/cms/media-library-browser";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import {
  adminCreate,
  adminShow,
  adminUpdate,
  resolveAdminAssetUrl,
  ensureCsrfToken,
  getCsrfTokenFromCookie,
  ValidationError,
} from "@/lib/cms-admin-client";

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

type GalleryEditorProps = {
  galleryId?: number;
};

export default function GalleryEditor({ galleryId }: GalleryEditorProps) {
  const router = useRouter();
  const isEditing = !!galleryId;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(isEditing);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<AdminGalleryFormData>({
    title: "",
    description: "",
    media_type: "image",
    embed_url: "",
    is_active: true,
    sort_order: 0,
  });

  const [currentFile, setCurrentFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [libraryBrowserOpen, setLibraryBrowserOpen] = useState(false);
  const [existingFileUrl, setExistingFileUrl] = useState<string | null>(null);
  const [existingMediaFileId, setExistingMediaFileId] = useState<number | null>(null);

  // Load existing gallery item for editing
  useEffect(() => {
    if (!galleryId) return;
    setLoading(true);
    adminShow<AdminResourceResponse<AdminGalleryItem>>("admin/gallery", galleryId)
      .then((res) => {
        const item = res.data;
        setForm({
          title: item.title,
          description: item.description ?? "",
          media_type: item.media_type,
          embed_url: item.embed_url ?? "",
          is_active: item.is_active,
          sort_order: item.sort_order,
        });

        // Set preview for existing images/videos (fallback to file_path when no thumbnail)
        const mediaPath = item.thumbnail_path ?? item.file_path;
        if (mediaPath && (item.media_type === "image" || item.media_type === "video_upload")) {
          setPreviewUrl(resolveAdminAssetUrl(mediaPath));
        }
      })
      .catch(() => setError("Gagal memuat galeri"))
      .finally(() => setLoading(false));
  }, [galleryId]);

  // Clean up preview URL on unmount
  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  // Clean up blob URL for existingFileUrl on unmount
  useEffect(() => {
    return () => {
      if (existingFileUrl && existingFileUrl.startsWith("blob:")) {
        URL.revokeObjectURL(existingFileUrl);
      }
    };
  }, [existingFileUrl]);

  const handleMediaTypeChange = (type: MediaType) => {
    setForm((prev) => ({
      ...prev,
      media_type: type,
      // Clear embed_url when switching away from youtube
      embed_url: type !== "youtube_embed" ? "" : prev.embed_url,
    }));
    setCurrentFile(null);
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

    setCurrentFile(file);
    setExistingFileUrl(null);

    // Create preview for images
    if (file.type.startsWith("image/")) {
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
    } else {
      setPreviewUrl(null);
    }
  };

  const handleLibrarySelect = (mediaFile: AdminMediaFile) => {
    setCurrentFile(null);
    setExistingMediaFileId(mediaFile.id);
    setExistingFileUrl(mediaFile.url);
    if (mediaFile.mime_type?.startsWith("image/")) {
      setPreviewUrl(mediaFile.url);
    } else {
      setPreviewUrl(null);
    }
  };

  const handleSave = async () => {
    if (!form.title.trim()) {
      setError("Judul harus diisi");
      return;
    }

    if (form.media_type === "youtube_embed" && !form.embed_url?.trim()) {
      setError("URL YouTube harus diisi untuk tipe YouTube Embed");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      if (currentFile && (form.media_type === "image" || form.media_type === "video_upload")) {
        // File upload: must use FormData + custom fetch so Content-Type is
        // multipart/form-data with the correct boundary (JSON body can't encode Files)
        await ensureCsrfToken();
        const csrfToken = getCsrfTokenFromCookie();

        const formData = new FormData();
        formData.append("title", form.title);
        formData.append("media_type", form.media_type);
        if (form.description) formData.append("description", form.description);
        if (form.embed_url) formData.append("embed_url", form.embed_url);
        // Laravel boolean validation accepts integer 1/0 natively
        formData.append("is_active", form.is_active ? "1" : "0");
        formData.append("sort_order", String(form.sort_order ?? 0));
        formData.append("file", currentFile);
        if (isEditing) formData.append("_method", "PUT");

        const baseUrl =
          process.env.NEXT_PUBLIC_BACKEND_API_BASE_URL?.replace(/\/+$/, "") ??
          "http://localhost:8000/api/v1";
        const url = `${baseUrl}/admin/gallery${isEditing ? `/${galleryId}` : ""}`;

        const response = await fetch(url, {
          method: "POST",
          credentials: "include",
          headers: {
            Accept: "application/json",
            ...(csrfToken ? { "X-XSRF-TOKEN": csrfToken } : {}),
          },
          body: formData,
        });

        if (!response.ok) {
          const body = await response.json().catch(() => null);
          console.error("[Gallery save] HTTP", response.status, body);
          if (response.status === 422 && body?.errors) {
            const details = Object.values(body.errors as Record<string, string[]>).flat().join(", ");
            throw new Error(details);
          }
          const msg = body?.message ?? `Gagal menyimpan (HTTP ${response.status})`;
          throw new Error(msg);
        }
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
      router.push("/cms/dashboard/gallery");
    } catch (err) {
      if (err instanceof ValidationError) {
        const details = Object.values(err.fieldErrors).flat().join(", ");
        setError(details || "Validasi gagal");
      } else {
        setError(err instanceof Error ? err.message : "Gagal menyimpan");
      }
    } finally {
      setSaving(false);
    }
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

            <div className="space-y-2">
              <Label htmlFor="description">Deskripsi</Label>
              <Textarea
                id="description"
                value={form.description ?? ""}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, description: e.target.value }))
                }
                rows={4}
                placeholder="Deskripsi opsional untuk item galeri"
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
                <SelectTrigger>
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
                {form.media_type === "video_upload" && (
                  <p className="text-xs text-muted-foreground">
                    Ukuran maksimum: 50MB. Format yang didukung: MP4, MOV, AVI
                  </p>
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
