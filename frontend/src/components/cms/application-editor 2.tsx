"use client";

import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";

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
import { Textarea } from "@/components/ui/textarea";
import {
  adminCreate,
  adminShow,
  adminUpdate,
  resolveAdminAssetUrl,
} from "@/lib/cms-admin-client";

import type {
  AdminApplication,
  AdminApplicationFormData,
  AdminResourceResponse,
} from "@/lib/cms-admin-types";

type ApplicationEditorProps = {
  applicationId?: number;
};

function titleToSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

export default function ApplicationEditor({ applicationId }: ApplicationEditorProps) {
  const router = useRouter();
  const isEditing = !!applicationId;

  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(isEditing);
  const [error, setError] = useState<string | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);

  const [form, setForm] = useState<AdminApplicationFormData>({
    name: "",
    slug: "",
    description: "",
    url_link: "",
    category: "layanan",
    location: "homepage",
    is_active: true,
  });

  // Load existing application for editing
  useEffect(() => {
    if (!applicationId) return;
    setLoading(true);
    adminShow<AdminResourceResponse<AdminApplication>>("admin/applications", applicationId)
      .then((res) => {
        const app = res.data;
        setForm({
          name: app.name,
          slug: app.slug,
          description: app.description ?? "",
          url_link: app.url_link,
          category: app.category,
          location: app.location,
          is_active: app.is_active,
        });
        // Load existing banner
        if (app.banner_path) {
          setBannerPreview(resolveAdminAssetUrl(app.banner_path));
        }
      })
      .catch(() => setError("Gagal memuat aplikasi"))
      .finally(() => setLoading(false));
  }, [applicationId]);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      // Auto-generate slug from name if not set
      const slug = form.slug || titleToSlug(form.name);

      // Use FormData for banner upload
      if (bannerFile) {
        // Ensure CSRF token is present
        const csrfToken = await (async () => {
          const response = await fetch(
            `${process.env.NEXT_PUBLIC_BACKEND_API_BASE_URL?.replace(/\/+$/, "") ?? "http://localhost:8000/api/v1"}/../sanctum/csrf-cookie`,
            { credentials: "include" }
          );
          if (!response.ok) return null;
          const match = document.cookie.match(/XSRF-TOKEN=([^;]+)/);
          return match ? decodeURIComponent(match[1]) : null;
        })();

        const formData = new FormData();
        formData.append("name", form.name);
        formData.append("slug", slug);
        formData.append("url_link", form.url_link);
        if (form.description) formData.append("description", form.description);
        if (form.category) formData.append("category", form.category);
        if (form.location) formData.append("location", form.location);
        if (form.is_active) formData.append("is_active", "1");
        formData.append("banner", bannerFile);
        if (isEditing) formData.append("_method", "PUT");

        const baseUrl =
          process.env.NEXT_PUBLIC_BACKEND_API_BASE_URL?.replace(/\/+$/, "") ??
          "http://localhost:8000/api/v1";
        const url = `${baseUrl}/admin/applications${isEditing ? `/${applicationId}` : ""}`;

        const headers: Record<string, string> = {};
        if (csrfToken) headers["X-XSRF-TOKEN"] = csrfToken;

        const response = await fetch(url, {
          method: "POST",
          credentials: "include",
          headers,
          body: formData,
        });

        if (!response.ok) {
          const data = await response.json().catch(() => ({ message: "Gagal menyimpan" }));
          throw new Error(data.message ?? "Gagal menyimpan");
        }
      } else {
        if (isEditing) {
          await adminUpdate("admin/applications", applicationId!, { ...form, slug });
        } else {
          await adminCreate("admin/applications", { ...form, slug });
        }
      }
      router.push("/cms/dashboard/applications");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan");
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

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {isEditing ? "Edit Aplikasi" : "Tambah Aplikasi Baru"}
          </h1>
          {isEditing && (
            <p className="text-sm text-muted-foreground">
              Mengedit aplikasi yang sudah ada
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => router.push("/cms/dashboard/applications")}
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

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        {/* Main content */}
        <Card>
          <CardContent className="space-y-4 pt-6">
            <div className="space-y-2">
              <Label htmlFor="name">Nama Aplikasi</Label>
              <Input
                id="name"
                value={form.name}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    name: e.target.value,
                    // Auto-generate slug if not manually set
                    slug:
                      prev.slug === "" || prev.slug === titleToSlug(prev.name)
                        ? titleToSlug(e.target.value)
                        : prev.slug,
                  }))
                }
                placeholder="Masukkan nama aplikasi"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="slug">Slug (URL)</Label>
              <Input
                id="slug"
                value={form.slug ?? ""}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, slug: e.target.value }))
                }
                placeholder="url-dari-nama-aplikasi"
              />
              <p className="text-xs text-muted-foreground">
                URL slug untuk aplikasi. Biarkan kosong untuk generate otomatis.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="url_link">URL Aplikasi</Label>
              <Input
                id="url_link"
                value={form.url_link}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, url_link: e.target.value }))
                }
                placeholder="https://..."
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
                rows={3}
                placeholder="Deskripsi singkat aplikasi"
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
                <Label htmlFor="category">Kategori</Label>
                <Select
                  value={form.category}
                  onValueChange={(val) =>
                    setForm((prev) => ({ ...prev, category: val }))
                  }
                >
                  <SelectTrigger id="category">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mahkamah_agung">Mahkamah Agung</SelectItem>
                    <SelectItem value="pn">PN</SelectItem>
                    <SelectItem value="layanan">Layanan</SelectItem>
                    <SelectItem value="inovasi_internal">Inovasi Internal</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="location">Lokasi</Label>
                <Select
                  value={form.location}
                  onValueChange={(val) =>
                    setForm((prev) => ({ ...prev, location: val }))
                  }
                >
                  <SelectTrigger id="location">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="homepage">Homepage</SelectItem>
                    <SelectItem value="sidebar">Sidebar</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="is_active"
                  checked={form.is_active}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, is_active: e.target.checked }))
                  }
                  className="rounded border-input"
                />
                <Label htmlFor="is_active" className="font-normal">
                  Aplikasi aktif
                </Label>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Banner Gambar</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {(bannerPreview || bannerFile) && (
                <div className="relative w-full aspect-video rounded-md overflow-hidden border bg-muted">
                  <img
                    src={bannerFile ? URL.createObjectURL(bannerFile) : bannerPreview ?? ""}
                    alt="Banner preview"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="banner">Upload Banner</Label>
                <Input
                  id="banner"
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setBannerFile(file);
                      setBannerPreview(URL.createObjectURL(file));
                    }
                  }}
                  className="cursor-pointer"
                />
                <p className="text-xs text-muted-foreground">
                  Format: JPG, PNG, WebP. Maks 2MB.
                </p>
              </div>
              {(bannerPreview || bannerFile) && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setBannerFile(null);
                    setBannerPreview(null);
                    if (bannerPreview) {
                      // Keep existing banner preview until save
                      setBannerPreview(null);
                    }
                  }}
                >
                  Hapus Banner
                </Button>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
