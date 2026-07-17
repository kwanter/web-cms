"use client";

import { Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useEffect, useCallback } from "react";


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
import {
  adminCreate,
  adminPreview,
  adminShow,
  adminUpdate,
  adminUploadAttachment,
  adminUploadImage,
  adminUploadPostMedia,
  resolveAdminAssetUrl,
} from "@/lib/cms-admin-client";
import { decodeBasicHtmlEntities, stripHtml } from "@/lib/cms-mappers";
import { sanitizeHtml } from "@/lib/sanitize-html";

import type {
  AdminPost,
  AdminPostFormData,
  AdminResourceResponse,
} from "@/lib/cms-admin-types";


const STATUS_OPTIONS = [
  { value: "draft", label: "Draf" },
  { value: "published", label: "Terbit" },
  { value: "scheduled", label: "Terjadwal" },
] as const;

// WITA offset: UTC+8 = 8 hours ahead of UTC
const WITA_OFFSET_MS = 8 * 60 * 60 * 1000;

function formatDateTimeLocal(isoString: string | null | undefined): string {
  if (!isoString) return "";
  try {
    const date = new Date(isoString);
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
    const utcH = ((h - 8) + 24) % 24;
    const utcDate = new Date(Date.UTC(y, mo - 1, d, utcH, mi, 0, 0));
    return utcDate.toISOString();
  } catch {
    return "";
  }
}

type PageEditorProps = {
  pageId?: number;
};

export default function PageEditor({ pageId }: PageEditorProps) {
  const router = useRouter();
  const isEditing = !!pageId;

  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [showInlinePreview, setShowInlinePreview] = useState(false);
  const [loading, setLoading] = useState(isEditing);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<AdminPostFormData>({
    title: "",
    slug: "",
    excerpt: "",
    content: "",
    status: "draft",
    published_at: null,
  });

  // Load existing page for editing
  useEffect(() => {
    if (!pageId) return;
    setLoading(true);
    adminShow<AdminResourceResponse<AdminPost>>("admin/pages", pageId)
      .then((response) => {
        const page = response.data;
        if (!page) {
          setError("Data halaman tidak ditemukan");
          return;
        }
        setForm({
          title: page.title,
          slug: page.slug,
          excerpt: decodeBasicHtmlEntities(stripHtml(page.excerpt)),
          content: page.content ?? "",
          status: page.status,
          published_at: page.published_at,
        });
      })
      .catch((err) => {
        console.error("Failed to load page:", err);
        setError(err instanceof Error ? err.message : "Gagal memuat halaman");
      })
      .finally(() => setLoading(false));
  }, [pageId]);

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
      const pageData = { ...form, slug };

      if (isEditing) {
        await adminUpdate("admin/pages", pageId!, pageData);
      } else {
        await adminCreate("admin/pages", pageData);
      }
      router.push("/cms/dashboard/pages");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan");
    } finally {
      setSaving(false);
    }
  };

  const handlePreview = async () => {
    if (!isEditing || !pageId) {
      // For new pages, save first then preview
      try {
        setSaving(true);
        const slug = form.slug || titleToSlug(form.title);
        const pageData = { ...form, slug };
        const result = isEditing
          ? await adminUpdate("admin/pages", pageId!, pageData)
          : await adminCreate("admin/pages", pageData);
        const previewId = isEditing ? pageId : (result as { data: { id: number } }).data.id;
        const { preview_url } = await adminPreview("admin/pages", previewId);
        window.open(preview_url, "_blank", "noopener,noreferrer");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Gagal memuat pratinjau");
      } finally {
        setSaving(false);
      }
      return;
    }

    // For existing pages: auto-save current form content first, then open preview
    setPreviewing(true);
    try {
      await adminUpdate("admin/pages", pageId, {
        title: form.title,
        slug: form.slug,
        content: form.content,
        excerpt: form.excerpt,
      });
      const { preview_url } = await adminPreview("admin/pages", pageId);
      window.open(preview_url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat pratinjau");
    } finally {
      setPreviewing(false);
    }
  };

  // Image upload for RichTextEditor in pages
  const handleEditorImageUpload = async (file: File): Promise<string> => {
    const result = await adminUploadImage(file);
    return resolveAdminAssetUrl(result.data.url) ?? result.data.url;
  };

  // Attachment upload for RichTextEditor
  // Uses adminUploadPostMedia() when pageId is known — backend links the file
  // to a PostMedia record for future cleanup. Falls back to adminUploadAttachment()
  // for unsaved pages (no tracking until first save).
  const handleEditorAttachmentUpload = async (file: File, pageId?: number): Promise<string> => {
    if (pageId) {
      const { url } = await adminUploadPostMedia(pageId, file);
      return url;
    }
    const url = await adminUploadAttachment(file);
    return resolveAdminAssetUrl(url) ?? url;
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
            {isEditing ? "Edit Halaman" : "Buat Halaman Baru"}
          </h1>
          {isEditing && (
            <p className="text-sm text-muted-foreground">
              Mengedit halaman yang sudah ada
            </p>
          )}
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button
            variant="outline"
            onClick={() => router.push("/cms/dashboard/pages")}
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
                placeholder="Masukkan judul halaman"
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
              <textarea
                id="excerpt"
                value={form.excerpt ?? ""}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, excerpt: e.target.value }))
                }
                placeholder="Ringkasan singkat halaman (opsional)"
                className="w-full min-h-[72px] rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                rows={3}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="content">Konten</Label>
              <RichTextEditor
                value={form.content ?? ""}
                onChange={(value) =>
                  setForm((prev) => ({ ...prev, content: value }))
                }
                placeholder="Tulis konten halaman di sini..."
                minHeight="400px"
                onImageUpload={handleEditorImageUpload}
                onAttachmentUpload={handleEditorAttachmentUpload}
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
          <div className="p-6 bg-background min-h-[400px]">
            <div className="page-stack">
              <section className="shell-inner screen-intro">
                <p className="screen-intro__breadcrumb">Beranda / Halaman</p>
                <h1>{form.title || "Tanpa Judul"}</h1>
                {form.excerpt && (
                  <p className="screen-intro__description">{form.excerpt}</p>
                )}
              </section>
              <section className="shell-inner">
                <div className="content-column">
                  <div className="surface">
                    <h2 className="surface__title">Konten halaman</h2>
                    
                    <div className="article-body"
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(form.content || "<p><em>Belum ada konten</em></p>") }}
                    />
                  </div>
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
