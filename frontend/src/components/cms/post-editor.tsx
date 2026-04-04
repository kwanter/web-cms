"use client";

import { Eye } from "lucide-react";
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
} from "@/lib/cms-admin-client";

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

const CATEGORY_OPTIONS = [
  { value: "berita_umum", label: "Berita Umum" },
  { value: "pengumuman", label: "Pengumuman" },
  { value: "artikel", label: "Artikel" },
  { value: "liputan", label: "Liputan" },
  { value: "kegiatan", label: "Kegiatan" },
];

type PostEditorProps = {
  postId?: number;
};

export default function PostEditor({ postId }: PostEditorProps) {
  const router = useRouter();
  const isEditing = !!postId;

  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [loading, setLoading] = useState(isEditing);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<AdminPostFormData>({
    title: "",
    slug: "",
    excerpt: "",
    content: "",
    type_category: "berita_umum",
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
      .then((res) => {
        const post = res.data;
        setForm({
          title: post.title,
          slug: post.slug,
          excerpt: post.excerpt ?? "",
          content: post.content ?? "",
          type_category: post.type_category ?? "berita_umum",
          status: post.status,
          featured_image_path: post.featured_image_path,
          video_url: post.video_url,
          published_at: post.published_at,
        });
      })
      .catch(() => setError("Gagal memuat berita"))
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
      if (isEditing) {
        await adminUpdate("admin/posts", postId!, form);
      } else {
        await adminCreate("admin/posts", form);
      }
      router.push("/dashboard/posts");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan");
    } finally {
      setSaving(false);
    }
  };

  const handlePreview = async () => {
    if (!isEditing || !postId) {
      // For new posts, save first then preview
      try {
        setSaving(true);
        const result = isEditing
          ? await adminUpdate("admin/posts", postId!, form)
          : await adminCreate("admin/posts", form);
        // Use the returned post ID for preview
        const previewId = isEditing ? postId : (result as { data: { id: number } }).data.id;
        const { preview_url } = await adminPreview("admin/posts", previewId);
        window.open(preview_url, "_blank");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Gagal memuat pratinjau");
      } finally {
        setSaving(false);
      }
      return;
    }

    setPreviewing(true);
    try {
      const { preview_url } = await adminPreview("admin/posts", postId);
      window.open(preview_url, "_blank");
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
      <div className="flex items-center justify-between">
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
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => router.push("/dashboard/posts")}
          >
            Batal
          </Button>
          <Button
            variant="outline"
            onClick={handlePreview}
            disabled={previewing || saving}
          >
            <Eye className="w-4 h-4 mr-2" />
            {previewing ? "Membuka..." : "Pratinjau"}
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

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        {/* Main content */}
        <Card>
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
                  value={form.type_category ?? "berita_umum"}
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

              {form.status === "scheduled" && (
                <div className="space-y-2">
                  <Label htmlFor="published_at">Tanggal Terbit</Label>
                  <Input
                    id="published_at"
                    type="datetime-local"
                    value={
                      form.published_at
                        ? new Date(form.published_at).toISOString().slice(0, 16)
                        : ""
                    }
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        published_at: e.target.value
                          ? new Date(e.target.value).toISOString()
                          : null,
                      }))
                    }
                  />
                </div>
              )}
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
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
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
