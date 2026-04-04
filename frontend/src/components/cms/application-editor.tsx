"use client";

import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  adminCreate,
  adminShow,
  adminUpdate,
} from "@/lib/cms-admin-client";

import type {
  AdminApplication,
  AdminApplicationFormData,
  AdminResourceResponse,
} from "@/lib/cms-admin-types";


type ApplicationEditorProps = {
  applicationId?: number;
};

export default function ApplicationEditor({ applicationId }: ApplicationEditorProps) {
  const router = useRouter();
  const isEditing = !!applicationId;

  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(isEditing);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<AdminApplicationFormData>({
    name: "",
    description: "",
    url_link: "",
    category: "umum",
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
          description: app.description ?? "",
          url_link: app.url_link,
          category: app.category,
          location: app.location,
          is_active: app.is_active,
        });
      })
      .catch(() => setError("Gagal memuat aplikasi"))
      .finally(() => setLoading(false));
  }, [applicationId]);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      if (isEditing) {
        await adminUpdate("admin/applications", applicationId!, form);
      } else {
        await adminCreate("admin/applications", form);
      }
      router.push("/dashboard/applications");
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
            onClick={() => router.push("/dashboard/applications")}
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
                  setForm((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="Masukkan nama aplikasi"
              />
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
                <Input
                  id="category"
                  value={form.category ?? ""}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, category: e.target.value }))
                  }
                  placeholder="umum"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="location">Lokasi</Label>
                <Input
                  id="location"
                  value={form.location ?? ""}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, location: e.target.value }))
                  }
                  placeholder="homepage"
                />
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
        </div>
      </div>
    </div>
  );
}
