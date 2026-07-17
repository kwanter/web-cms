"use client";

import { Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";


import { CollectionSelector } from "@/components/cms/collection-selector";
import { RichTextEditor } from "@/components/cms/rich-text-editor";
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
import { getBrowserApiBase } from "@/lib/api-config";
import {
  adminCreate,
  adminCreateTempDraft,
  adminPreview,
  adminRequest,
  adminShow,
  adminUpdate,
  adminUploadAttachment,
  adminUploadImage,
  adminUploadPostMedia,
  resolveAdminAssetUrl,
  ValidationError,
} from "@/lib/cms-admin-client";
import { decodeBasicHtmlEntities, stripHtml } from "@/lib/cms-mappers";
import { sanitizeHtml } from "@/lib/sanitize-html";

import type {
  AdminPost,
  AdminPostFormData,
  AdminPostMedia,
  AdminResourceResponse,
} from "@/lib/cms-admin-types";


const STATUS_OPTIONS = [
  { value: "draft", label: "Draf" },
  { value: "published", label: "Terbit" },
  { value: "scheduled", label: "Terjadwal" },
] as const;

const CATEGORY_OPTIONS = [
  { value: "berita", label: "Berita" },
  { value: "pengumuman", label: "Pengumuman" },
  { value: "artikel", label: "Artikel" },
  { value: "liputan", label: "Liputan" },
  { value: "kegiatan", label: "Kegiatan" },
  { value: "prestasi", label: "Prestasi" },
  { value: "ucapan", label: "Ucapan" },
  { value: "relaas", label: "Relaas" },
  { value: "maklumat", label: "Maklumat" },
  { value: "lelang", label: "Lelang" },
];

type PostEditorProps = {
  postId?: number;
};

function resolveContentAssetUrls(html: string): string {
  if (!html) return html;
  const hasRelativeAssets = html.includes('src="/storage/') || html.includes("src='/storage/") || html.includes('src=storage/');
  if (!hasRelativeAssets) return html;
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");
    // Resolve relative URLs for both <img> and <iframe> elements
    const elements = doc.querySelectorAll("img[src], iframe[src]");
    elements.forEach((el) => {
      const src = el.getAttribute("src");
      if (src && (src.startsWith("/storage/") || src.startsWith("storage/"))) {
        const resolved = resolveAdminAssetUrl(src);
        if (resolved) el.setAttribute("src", resolved);
      }
    });
    return doc.body.innerHTML;
  } catch {
    return html;
  }
}

// WITA offset: UTC+8 = 8 hours ahead of UTC
const WITA_OFFSET_MS = 8 * 60 * 60 * 1000;

function formatDateTimeLocal(isoString: string | null | undefined): string {
  if (!isoString) return "";
  try {
    const date = new Date(isoString);
    // Convert UTC → WITA via fixed offset (not browser timezone methods)
    const witaMs = date.getTime() + WITA_OFFSET_MS;
    const wita = new Date(witaMs);
    const y = wita.getUTCFullYear();
    const mo = String(wita.getUTCMonth() + 1).padStart(2, "0");
    const d = String(wita.getUTCDate()).padStart(2, "0");
    const h = String(wita.getUTCHours()).padStart(2, "0");
    const mi = String(wita.getUTCMinutes()).padStart(2, "0");
    return `${y}-${mo}-${d}T${h}:${mi}`;
  } catch {
    return "";
  }
}

function parseDateTimeLocal(localString: string): string {
  try {
    const [datePart, timePart] = localString.split("T");
    const [y, mo, d] = datePart.split("-").map(Number);
    const [h, mi] = timePart.split(":").map(Number);
    // WITA hour → UTC: subtract 8h with wrap-around
    const utcH = ((h - 8) + 24) % 24;
    const utcDate = new Date(Date.UTC(y, mo - 1, d, utcH, mi, 0, 0));
    return utcDate.toISOString();
  } catch {
    return "";
  }
}

export default function PostEditor({ postId }: PostEditorProps) {
  const router = useRouter();
  const isEditing = !!postId;

  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [showInlinePreview, setShowInlinePreview] = useState(false);
  const [loading, setLoading] = useState(isEditing);
  const [error, setError] = useState<string | null>(null);
  const [media, setMedia] = useState<AdminPostMedia[]>([]);
  const [pendingDeleteIds, setPendingDeleteIds] = useState<Set<number>>(new Set());
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [syncToGallery, setSyncToGallery] = useState(false);
  const [selectedCollectionId, setSelectedCollectionId] = useState<number | null>(null);

  const [form, setForm] = useState<AdminPostFormData>({
    title: "",
    slug: "",
    excerpt: "",
    content: "",
    type_category: "berita",
    status: "draft",
    featured_image_path: null,
    video_url: null,
    published_at: null,
  });

  // Load existing post for editing
  useEffect(() => {
    if (!postId) return;
    setLoading(true);
    adminShow<AdminResourceResponse<AdminPost>>("admin/posts", postId)
      .then((response) => {
        const post = response.data;
        if (!post) {
          setError("Data berita tidak ditemukan");
          return;
        }
        setForm({
          title: post.title,
          slug: post.slug,
          excerpt: decodeBasicHtmlEntities(stripHtml(post.excerpt)),
          content: resolveContentAssetUrls(post.content ?? ""),
          type_category: post.type_category ?? "berita",
          status: post.status,
          featured_image_path: post.featured_image_path,
          video_url: post.video_url,
          published_at: post.published_at,
        });
        // Load media gallery
        setMedia(post.media ?? []);
        // Load sync_to_gallery state
        setSyncToGallery(post.sync_to_gallery ?? false);
      })
      .catch((err) => {
        console.error("Failed to load post:", err);
        setError(err instanceof Error ? err.message : "Gagal memuat berita");
      })
      .finally(() => setLoading(false));
  }, [postId]);

  // Auto-generate slug from title
  const handleTitleChange = useCallback((title: string) => {
    setForm((prev) => ({
      ...prev,
      title,
      slug:
        prev.slug === "" || prev.slug === titleToSlug(prev.title)
          ? titleToSlug(title)
          : prev.slug,
    }));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      // Auto-generate slug from title if empty
      const slug = form.slug || titleToSlug(form.title);
      const postData = {
        ...form,
        slug,
        sync_to_gallery: syncToGallery,
      };
      if (isEditing) {
        await adminUpdate("admin/posts", postId!, postData);
        // Delete staged media items after post is saved
        if (pendingDeleteIds.size > 0) {
          await Promise.all(
            [...pendingDeleteIds].map((mediaId) =>
              adminRequest<void>(`admin/posts/${postId}/media/${mediaId}`, {
                method: "DELETE",
              }),
            ),
          );
          setPendingDeleteIds(new Set());
        }
        toast.success("Berita berhasil disimpan");
        router.push("/cms/dashboard/posts");
      } else {
        const result = await adminCreate<AdminPost>("admin/posts", postData);
        toast.success("Berita berhasil disimpan");
        // Redirect to edit page so media can be added
        router.push(`/cms/dashboard/posts/${result.id}/edit`);
      }
    } catch (err) {
      if (err instanceof ValidationError) {
        const details = Object.values(err.fieldErrors).flat().join(", ");
        setError(details || "Validation error");
      } else {
        setError(err instanceof Error ? err.message : "Gagal menyimpan");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAddMedia = async (files: FileList | File[]) => {
    if (!postId) return;
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;

    setUploadingMedia(true);
    setError(null);
    try {
      const formData = new FormData();
      fileArray.forEach((file) => { formData.append("files[]", file); });
      if (selectedCollectionId) {
        formData.append("collection_id", selectedCollectionId.toString());
      }

      const response = await fetch(
        `${getBrowserApiBase()}/admin/posts/${postId}/media/batch`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            Accept: "application/json",
            "X-XSRF-TOKEN": (await import("@/lib/cms-admin-client")).getCsrfTokenFromCookie() ?? "",
          },
          body: formData,
        },
      );

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.message ?? `Upload failed (${response.status})`);
      }

      const result: { data: AdminPostMedia[] } = await response.json();
      setMedia((prev) => [...prev, ...result.data.flat()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengunggah media");
    } finally {
      setUploadingMedia(false);
    }
  };

  // Image upload for RichTextEditor
  const handleEditorImageUpload = async (file: File): Promise<string> => {
    const result = await adminUploadImage(file);
    return resolveAdminAssetUrl(result.data.url) ?? result.data.url;
  };

  // Attachment upload for RichTextEditor
  // Uses adminUploadPostMedia() when postId is known — backend links the file
  // to a PostMedia record for future cleanup. Falls back to adminUploadAttachment()
  // for unsaved posts (no tracking until first save).
  const handleEditorAttachmentUpload = async (file: File, postId?: number): Promise<string> => {
    if (postId) {
      const { url, media: newMedia } = await adminUploadPostMedia(postId, file);
      // Add the new attachment to the local media list so it appears in the sidebar
      setMedia((prev) => [...prev, newMedia]);
      return url;
    }
    const url = await adminUploadAttachment(file);
    return resolveAdminAssetUrl(url) ?? url;
  };

  const handleDeleteMedia = (mediaId: number) => {
    // Stage for deletion — actual delete happens on save
    setPendingDeleteIds((prev) => {
      const next = new Set(prev);
      next.add(mediaId);
      return next;
    });
    setMedia((prev) => prev.filter((m) => m.id !== mediaId));
  };

  const handleToggleMediaSync = async (mediaId: number, syncToGallery: boolean) => {
    if (!postId) return;
    // Optimistic update
    setMedia((prev) =>
      prev.map((m) => (m.id === mediaId ? { ...m, sync_to_gallery: syncToGallery } : m)),
    );
    try {
      await adminRequest<void>(`admin/posts/${postId}/media/${mediaId}`, {
        method: "PUT",
        body: { sync_to_gallery: syncToGallery },
      });
    } catch {
      // Revert on failure
      setMedia((prev) =>
        prev.map((m) => (m.id === mediaId ? { ...m, sync_to_gallery: !syncToGallery } : m)),
      );
      setError("Gagal mengubah status galeri");
    }
  };

  const handlePreview = async () => {
    if (!isEditing || !postId) {
      // For new posts, create temporary draft for preview
      try {
        setPreviewing(true);
        const body = form.content || "";
        const { data: tempDraft } = await adminCreateTempDraft({
          title: form.title,
          body,
          category: form.type_category,
        });
        const { preview_url } = await adminPreview("admin/posts", tempDraft.id);
        window.open(preview_url, "_blank", "noopener,noreferrer");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Gagal memuat pratinjau");
      } finally {
        setPreviewing(false);
      }
      return;
    }

    // For existing posts: auto-save current form content first, then open preview
    setPreviewing(true);
    try {
      await adminUpdate("admin/posts", postId, {
        title: form.title,
        slug: form.slug,
        excerpt: form.excerpt,
        content: form.content,
        type_category: form.type_category,
        status: form.status,
        featured_image_path: form.featured_image_path,
        video_url: form.video_url,
        published_at: form.published_at,
      });
      const { preview_url } = await adminPreview("admin/posts", postId);
      window.open(preview_url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat pratinjau");
    } finally {
      setPreviewing(false);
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {isEditing ? "Edit Berita" : "Tulis Berita Baru"}
          </h1>
          {isEditing && (
            <p className="text-sm text-muted-foreground">
              Mengedit berita yang sudah ada
            </p>
          )}
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button
            variant="outline"
            onClick={() => { setPendingDeleteIds(new Set()); router.push("/cms/dashboard/posts"); }}
          >
            Batal
          </Button>
          <Button
            variant="outline"
            onClick={() => setShowInlinePreview((v) => !v)}
          >
            {showInlinePreview ? (
              <>
                <EyeOff className="w-4 h-4 mr-2" />
                Sembunyikan Pratinjau
              </>
            ) : (
              <>
                <Eye className="w-4 h-4 mr-2" />
                Tampilkan Pratinjau
              </>
            )}
          </Button>
          <Button
            variant="outline"
            onClick={handlePreview}
            disabled={previewing || saving}
          >
            <Eye className="w-4 h-4 mr-2" />
            {previewing ? "Membuka..." : "Buka di Tab Baru"}
          </Button>
          <Button onClick={handleSave} disabled={saving || previewing}>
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

      <div className="grid gap-6 grid-cols-1 lg:grid-cols-[1fr_300px]">
        {/* Main content */}
        <Card className="min-w-0 overflow-hidden">
          <CardContent className="space-y-4 pt-6">
            <div className="space-y-2">
              <Label htmlFor="title">Judul</Label>
              <Input
                id="title"
                value={form.title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="Masukkan judul berita"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="slug">Slug</Label>
              <Input
                id="slug"
                value={form.slug}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, slug: e.target.value }))
                }
                placeholder="url-otomatis-dari-judul"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="excerpt">Ringkasan</Label>
              <Input
                id="excerpt"
                value={form.excerpt ?? ""}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, excerpt: e.target.value }))
                }
                placeholder="Ringkasan singkat berita"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="content">Konten</Label>
              <RichTextEditor
                value={form.content ?? ""}
                onChange={(value) =>
                  setForm((prev) => ({ ...prev, content: value }))
                }
                placeholder="Tulis konten berita di sini..."
                minHeight="300px"
                showPreview={true}
                onImageUpload={handleEditorImageUpload}
                onAttachmentUpload={handleEditorAttachmentUpload}
                postId={postId}
              />
            </div>
          </CardContent>
        </Card>

        {/* Sidebar settings */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Pengaturan</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Status</Label>
                <Select
                  value={form.status}
                  onValueChange={(val) =>
                    setForm((prev) => ({
                      ...prev,
                      status: val as AdminPostFormData["status"],
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Kategori</Label>
                <Select
                  value={form.type_category ?? "berita"}
                  onValueChange={(val) =>
                    setForm((prev) => ({ ...prev, type_category: val }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORY_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="published_at">Tanggal Terbit</Label>
                <Input
                  id="published_at"
                  type="datetime-local"
                  value={formatDateTimeLocal(form.published_at)}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      published_at: e.target.value
                        ? parseDateTimeLocal(e.target.value)
                        : null,
                    }))
                  }
                />
                <p className="text-xs text-muted-foreground">
                  Format: Tanggal dan jam terbit (WITA, UTC+8)
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Media</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="video_url">Video URL</Label>
                <Input
                  id="video_url"
                  value={form.video_url ?? ""}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      video_url: e.target.value || null,
                    }))
                  }
                  placeholder="https://youtube.com/..."
                />
                <p className="text-xs text-muted-foreground">
                  Tautan YouTube atau video lain
                </p>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t">
                <input
                  type="checkbox"
                  id="sync_to_gallery"
                  checked={syncToGallery}
                  onChange={(e) => setSyncToGallery(e.target.checked)}
                  className="rounded border-input"
                />
                <Label htmlFor="sync_to_gallery" className="font-normal cursor-pointer">
                  Tampilkan di Galeri
                </Label>
              </div>
            </CardContent>
          </Card>

          {/* Gallery Media Card */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm">Galeri Gambar</CardTitle>
                {pendingDeleteIds.size > 0 && (
                  <span className="text-xs text-muted-foreground">
                    {pendingDeleteIds.size} akan dihapus saat menyimpan
                  </span>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {media.filter((m) => ['image', 'video_upload', 'youtube_embed'].includes(m.media_type)).length > 0 ? (
                <div className="grid grid-cols-3 gap-2">
                  {media.filter((m) => ['image', 'video_upload', 'youtube_embed'].includes(m.media_type)).map((item) => (
                    <div
                      key={item.id}
                      className="relative group aspect-square rounded-md overflow-hidden border bg-muted"
                    >
                      {item.file_path && item.media_type === 'image' ? (
                        <img
                          src={resolveAdminAssetUrl(item.file_path) ?? ""}
                          alt={item.title ?? "Media"}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-muted">
                          <span className="text-xs text-muted-foreground truncate px-1">
                            {item.media_type === 'attachment' ? '📄 PDF' : item.media_type}
                          </span>
                        </div>
                      )}
                      {/* Sync toggle — only for image/video, not attachments */}
                      {(['image', 'video_upload', 'youtube_embed'].includes(item.media_type)) && (
                      <button
                        type="button"
                        onClick={() => handleToggleMediaSync(item.id, !item.sync_to_gallery)}
                        title={item.sync_to_gallery ? "Hapus dari galeri" : "Tampilkan di galeri"}
                        className={`absolute top-1 left-1 w-6 h-6 rounded-full text-xs font-bold transition-opacity ${
                          item.sync_to_gallery
                            ? "bg-green-500 text-white opacity-0 group-hover:opacity-100"
                            : "bg-yellow-500 text-black opacity-100"
                        }`}
                      >
                        ★
                      </button>
                      )}
                      {/* Delete button */}
                      <button
                        type="button"
                        onClick={() => handleDeleteMedia(item.id)}
                        className="absolute top-1 right-1 w-6 h-6 bg-destructive text-destructive-foreground rounded-full opacity-0 group-hover:opacity-100 transition-opacity text-xs font-bold"
                        title="Hapus"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground text-center py-4">
                  {isEditing ? "Belum ada gambar" : "Simpan berita dulu untuk menambahkan gambar"}
                </p>
              )}
              <div className="space-y-2">
                <Label htmlFor="add-media" className="sr-only">
                  Tambah Gambar
                </Label>
                <div className="space-y-2">
                  <CollectionSelector
                    value={selectedCollectionId}
                    onChange={setSelectedCollectionId}
                    disabled={uploadingMedia || !isEditing}
                  />
                  <Input
                    id="add-media"
                    type="file"
                    accept="image/*,video/*"
                    multiple
                    disabled={uploadingMedia || !isEditing}
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        handleAddMedia(e.target.files);
                        e.target.value = "";
                      }
                    }}
                    className="cursor-pointer"
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  {uploadingMedia
                    ? "Mengunggah..."
                    : isEditing
                      ? "Pilih beberapa gambar/video sekaligus"
                      : "Simpan berita terlebih dahulu"}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Inline live preview panel */}
      {showInlinePreview && (
        <div className="border-t-2 border-primary mt-6">
          <div className="sticky top-0 z-10 bg-muted px-4 py-2 flex items-center justify-between border-b">
            <span className="text-sm font-medium">Pratinjau Langsung</span>
            <button
              onClick={() => setShowInlinePreview(false)}
              className="text-muted-foreground hover:text-foreground text-sm"
            >
              Tutup
            </button>
          </div>
          <div className="p-3 sm:p-6 bg-background min-h-[300px] sm:min-h-[400px] overflow-x-auto">
            <div className="page-stack">
              <section className="shell-inner screen-intro">
                <p className="screen-intro__breadcrumb">Beranda / Berita</p>
                <h1>{form.title || "Tanpa Judul"}</h1>
                {form.excerpt && (
                  <p className="screen-intro__description">{form.excerpt}</p>
                )}
              </section>
              <section className="shell-inner">
                <div className="content-column">
                  
                  <div className="article-body"
                    dangerouslySetInnerHTML={{ __html: sanitizeHtml(form.content || "<p><em>Belum ada konten</em></p>") }}
                  />
                </div>
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function titleToSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}
