"use client";

import Image from "next/image";
import { useCallback, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { useObjectUrlPool } from "@/hooks/use-object-url-pool";
import { useSettingsForm } from "@/hooks/use-settings-form";
import { adminUploadImage } from "@/lib/cms-admin-client";

const IMAGE_KEYS = ["maklumat_publik_image", "maklumat_informasi_image"] as const;

type ImageKey = (typeof IMAGE_KEYS)[number];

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

  return (
    value.startsWith("/") ||
    value.startsWith("http://") ||
    value.startsWith("https://") ||
    // Local picks are previewed from an object URL before their upload lands;
    // the URL is display-only and never written to the settings value.
    value.startsWith("blob:")
  );
}

export default function MaklumatPelayananSettingsPage() {
  const { isAdminIt, isLoading: authLoading } = useAuth();
  // Pending per card, not globally: one card settling must not unlock another.
  const [pendingUploads, setPendingUploads] = useState<Partial<Record<ImageKey, boolean>>>({});
  const [uploadMessage, setUploadMessage] = useState<string | null>(null);
  const [localPreviews, setLocalPreviews] = useState<Partial<Record<ImageKey, string>>>({});
  // Handlers read the live previews through this ref so the state updater stays
  // pure and a late async completion always revokes the right URL.
  const localPreviewsRef = useRef<Partial<Record<ImageKey, string>>>({});
  // Only the newest upload per card is allowed to write a result.
  const uploadRequestIds = useRef<Partial<Record<ImageKey, number>>>({});
  const { create: createObjectUrl, revoke: revokeObjectUrl } = useObjectUrlPool();

  const { values, setValue, loading, saving, message, loadError, save } = useSettingsForm({
    keys: IMAGE_KEYS,
    defaults: defaultValues,
    // Non-admins must not fire the protected settings read at all.
    enabled: isAdminIt,
    successMessage: "Pengaturan gambar Maklumat Pelayanan berhasil disimpan.",
    errorMessage: "Gagal menyimpan pengaturan gambar Maklumat Pelayanan.",
    loadErrorMessage: "Gagal memuat pengaturan Maklumat Pelayanan.",
  });

  /** Swap the local preview of `key`, releasing the one it supersedes. */
  const setLocalPreview = useCallback(
    (key: ImageKey, url: string | null) => {
      const previous = localPreviewsRef.current[key];
      if (previous && previous !== url) revokeObjectUrl(previous);
      const next = { ...localPreviewsRef.current };
      if (url) next[key] = url;
      else delete next[key];
      localPreviewsRef.current = next;
      setLocalPreviews(next);
    },
    [revokeObjectUrl],
  );

  /** Mark one card's upload as in flight (or settled again). */
  const setUploadPending = (key: ImageKey, pending: boolean) => {
    setPendingUploads((prev) => {
      if (pending) return { ...prev, [key]: true };
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  // Saving is unsafe while any card's upload is unresolved: the untouched card
  // would still be persisted with its previous image, not the picked one.
  const anyUploadPending = IMAGE_KEYS.some((key) => pendingUploads[key] === true);

  const previewValues = useMemo(
    () => Object.fromEntries(imageConfigs.map((config) => [config.key, values[config.key] || config.fallback])) as Record<ImageKey, string>,
    [values],
  );

  // Upload feedback sits beside the hook's save message; a stale load error
  // must not mask feedback from a later successful action.
  const displayMessage = uploadMessage ?? message ?? loadError;

  const handleUpload = async (key: ImageKey, file: File | undefined) => {
    if (!file) return;

    // Per card, so one card's slow response cannot cancel another card's.
    const requestId = (uploadRequestIds.current[key] ?? 0) + 1;
    uploadRequestIds.current[key] = requestId;
    setUploadPending(key, true);
    setUploadMessage(null);
    // The picked file is shown immediately; the response only decides what the
    // settings field stores, so a blob URL never reaches the saved payload.
    setLocalPreview(key, createObjectUrl(file));
    try {
      const response = await adminUploadImage(file);
      // A newer pick owns this card now, so this result must not clobber it.
      if (uploadRequestIds.current[key] !== requestId) return;
      setValue(key, response.data.url || response.data.path);
      setLocalPreview(key, null);
      setUploadMessage("Gambar berhasil diunggah. Klik Simpan Perubahan untuk menerapkan ke beranda.");
    } catch {
      if (uploadRequestIds.current[key] !== requestId) return;
      // Fall back to the stored image: the failed pick is not the live one.
      setLocalPreview(key, null);
      setUploadMessage("Gagal mengunggah gambar. Pastikan file adalah gambar yang valid.");
    } finally {
      // Release this card only if its newest request is the one that just ended.
      if (uploadRequestIds.current[key] === requestId) setUploadPending(key, false);
    }
  };

  const handleSave = async () => {
    setUploadMessage(null);
    await save();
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
        <Button onClick={handleSave} disabled={saving || anyUploadPending || !!loadError}>
          {saving ? "Menyimpan..." : "Simpan Perubahan"}
        </Button>
      </div>

      {displayMessage ? (
        <Card className={displayMessage.includes("berhasil") ? "border-green-500" : "border-amber-500"}>
          <CardContent className="pt-6 text-sm">{displayMessage}</CardContent>
        </Card>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-2">
        {imageConfigs.map((config) => {
          const preview = localPreviews[config.key] ?? previewValues[config.key];
          const canPreview = isPreviewableImage(preview);
          const uploading = pendingUploads[config.key] === true;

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
