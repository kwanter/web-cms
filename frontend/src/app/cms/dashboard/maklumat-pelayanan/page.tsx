"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAdminResource } from "@/hooks/use-admin-resource";
import { useAuth } from "@/hooks/use-auth";
import { adminRequest, adminUpdateSettings, adminUploadImage } from "@/lib/cms-admin-client";

const IMAGE_KEYS = ["maklumat_publik_image", "maklumat_informasi_image"] as const;

type ImageKey = (typeof IMAGE_KEYS)[number];

type SettingItem = {
  key: string;
  value: string | null;
};

type ImageConfig = {
  key: ImageKey;
  title: string;
  description: string;
  fallback: string;
};

const defaultValues: Record<ImageKey, string> = {
  maklumat_publik_image: "/assets/quick-maklumat.jpg",
  maklumat_informasi_image: "/assets/quick-informasi-perkara.jpg",
};

const imageConfigs: ImageConfig[] = [
  {
    key: "maklumat_publik_image",
    title: "Maklumat Pelayanan",
    description: "Gambar kartu utama Maklumat Pelayanan di beranda.",
    fallback: "/assets/quick-maklumat.jpg",
  },
  {
    key: "maklumat_informasi_image",
    title: "Maklumat Pelayanan Informasi",
    description: "Gambar kartu Maklumat Pelayanan Informasi di beranda.",
    fallback: "/assets/quick-informasi-perkara.jpg",
  },
];

function isPreviewableImage(value: string | undefined) {
  if (!value) return false;

  return value.startsWith("/") || value.startsWith("http://") || value.startsWith("https://");
}

export default function MaklumatPelayananSettingsPage() {
  const { isAdminIt, isLoading: authLoading } = useAuth();
  const [values, setValues] = useState<Record<ImageKey, string>>(defaultValues);
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<ImageKey | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const { data: raw, loading, error } = useAdminResource<Record<string, SettingItem[]>>(
    async () => {
      if (authLoading || !isAdminIt) return {};
      return adminRequest<Record<string, SettingItem[]>>("admin/settings");
    },
    [authLoading, isAdminIt],
  );

  const previewValues = useMemo(
    () => Object.fromEntries(imageConfigs.map((config) => [config.key, values[config.key] || config.fallback])) as Record<ImageKey, string>,
    [values],
  );

  // Sync loaded settings into the editable form state.
  useEffect(() => {
    if (!raw) return;
    const next = { ...defaultValues };
    Object.values(raw).flat().forEach((setting) => {
      if (IMAGE_KEYS.includes(setting.key as ImageKey) && typeof setting.value === "string") {
        next[setting.key as ImageKey] = setting.value;
      }
    });
    setValues(next);
  }, [raw]);

  // Surface load failures via the same message banner used by save/upload actions.
  useEffect(() => {
    if (error) setMessage("Gagal memuat pengaturan Maklumat Pelayanan.");
  }, [error]);

  const setValue = (key: ImageKey, value: string) => {
    setValues((previous) => ({ ...previous, [key]: value }));
  };

  const handleUpload = async (key: ImageKey, file: File | undefined) => {
    if (!file) return;

    setUploadingKey(key);
    setMessage(null);
    try {
      const response = await adminUploadImage(file);
      setValue(key, response.data.url || response.data.path);
      setMessage("Gambar berhasil diunggah. Klik Simpan Perubahan untuk menerapkan ke beranda.");
    } catch {
      setMessage("Gagal mengunggah gambar. Pastikan file adalah gambar yang valid.");
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      await adminUpdateSettings({
        maklumat_publik_image: values.maklumat_publik_image,
        maklumat_informasi_image: values.maklumat_informasi_image,
      });
      setMessage("Pengaturan gambar Maklumat Pelayanan berhasil disimpan.");
    } catch {
      setMessage("Gagal menyimpan pengaturan gambar Maklumat Pelayanan.");
    } finally {
      setSaving(false);
    }
  };

  if (authLoading || loading) {
    return <div className="h-64 w-full animate-pulse rounded-2xl bg-muted" />;
  }

  if (!isAdminIt) {
    return (
      <Card>
        <CardContent className="pt-6 text-sm text-muted-foreground">
          Anda tidak memiliki akses untuk mengelola Maklumat Pelayanan.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="cms-page space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-3xl space-y-2">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Beranda</p>
          <h1 className="text-2xl font-bold tracking-tight">Maklumat Pelayanan</h1>
          <p className="text-sm leading-6 text-muted-foreground">
            Update dua gambar widget Maklumat Pelayanan di halaman depan. Upload gambar baru, cek preview, lalu simpan perubahan.
          </p>
        </div>
        <Button onClick={handleSave} disabled={saving || uploadingKey !== null}>
          {saving ? "Menyimpan..." : "Simpan Perubahan"}
        </Button>
      </div>

      {message ? (
        <Card className={message.includes("berhasil") ? "border-green-500" : "border-amber-500"}>
          <CardContent className="pt-6 text-sm">{message}</CardContent>
        </Card>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-2">
        {imageConfigs.map((config) => {
          const preview = previewValues[config.key];
          const canPreview = isPreviewableImage(preview);
          const uploading = uploadingKey === config.key;

          return (
            <Card key={config.key} className="overflow-hidden">
              <CardHeader>
                <CardTitle>{config.title}</CardTitle>
                <CardDescription>{config.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="relative min-h-[260px] overflow-hidden rounded-2xl border bg-muted">
                  {canPreview ? (
                    <Image src={preview} alt={`Preview ${config.title}`} fill sizes="(max-width: 1280px) 100vw, 50vw" className="object-contain p-3" />
                  ) : (
                    <div className="flex h-[260px] items-center justify-center px-6 text-center text-sm text-muted-foreground">
                      Preview tidak tersedia. Gunakan path /storage atau URL http(s).
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor={`${config.key}-file`}>Upload gambar</Label>
                  <Input
                    id={`${config.key}-file`}
                    type="file"
                    accept="image/*"
                    disabled={uploading || saving}
                    onChange={(event) => void handleUpload(config.key, event.target.files?.[0])}
                  />
                  <p className="text-xs text-muted-foreground">Rekomendasi: JPG/PNG/WebP, lebar minimal 1200px, rasio mendekati 4:3.</p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor={config.key}>Path / URL gambar</Label>
                  <Input
                    id={config.key}
                    value={values[config.key]}
                    placeholder={config.fallback}
                    disabled={uploading || saving}
                    onChange={(event) => setValue(config.key, event.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">Boleh pakai hasil upload `/storage/...` atau URL gambar `https://...`.</p>
                </div>

                {uploading ? <p className="text-sm text-muted-foreground">Mengunggah gambar...</p> : null}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
