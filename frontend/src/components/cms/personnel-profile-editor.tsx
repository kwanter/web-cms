"use client";

import { ImagePlus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";

import { useFormDirty } from "@/components/cms/editor-dirty";
import { MediaLibraryBrowser } from "@/components/cms/media-library-browser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useObjectUrlPool } from "@/hooks/use-object-url-pool";
import { useResourceForm } from "@/hooks/use-resource-form";
import { adminFormRequest, adminShow, ValidationError } from "@/lib/cms-admin-client";

import type { AdminMediaFile, AdminPersonnelProfile, AdminResourceResponse } from "@/lib/cms-admin-types";

const EMPTY = { name: "", category: "role_model" as AdminPersonnelProfile["category"], position: "", period: "", sort_order: 0, is_active: false };

export default function PersonnelProfileEditor({ profileId }: { profileId?: number }) {
  const [photo, setPhoto] = useState<File | null>(null);
  const [selectedMedia, setSelectedMedia] = useState<AdminMediaFile | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState("");
  const { create, revoke } = useObjectUrlPool();
  const { form, setField, loading, saving, error, submit } = useResourceForm({
    initial: EMPTY,
    loadKey: profileId,
    load: profileId ? async () => {
      const { data } = await adminShow<AdminResourceResponse<AdminPersonnelProfile>>("admin/personnel-profiles", profileId);
      setPreview(data.photo_url);
      return { name: data.name, category: data.category, position: data.position, period: data.period, sort_order: data.sort_order, is_active: data.is_active };
    } : undefined,
    loadErrorMessage: "Gagal memuat profil. Kembali ke daftar dan coba lagi.",
    successPath: "/cms/dashboard/personnel-profiles",
    mapSaveError: (err) => {
      if (err instanceof ValidationError) {
        const details = Object.values(err.fieldErrors).flat().join(", ");
        return details || "Validasi gagal";
      }
      return err instanceof Error ? err.message : "Gagal menyimpan";
    },
  });
  useFormDirty({ ...form, photo: photo?.name ?? null, media_file_id: selectedMedia?.id ?? null }, !loading);

  if (loading) return <p role="status" className="text-muted-foreground">Memuat profil...</p>;
  return (
    <form aria-labelledby="personnel-profile-title" className="max-w-2xl space-y-6 lg:max-w-4xl" onSubmit={event => {
      event.preventDefault();
      void submit(async () => {
        const data = new FormData();
        for (const [key, value] of Object.entries(form)) data.append(key, typeof value === "boolean" ? (value ? "1" : "0") : String(value));
        if (photo) data.append("photo", photo);
        if (selectedMedia) data.append("media_file_id", String(selectedMedia.id));
        await adminFormRequest(`admin/personnel-profiles${profileId ? `/${profileId}` : ""}`, { method: profileId ? "PUT" : "POST", formData: data });
      });
    }}>
      <div className="space-y-1">
        <h1 id="personnel-profile-title" className="text-2xl font-bold">{profileId ? "Edit Profil" : "Tambah Profil"}</h1>
        <p className="text-sm text-muted-foreground">Hanya satu Role Model boleh aktif. Agen Perubahan dapat memiliki beberapa profil aktif.</p>
      </div>
      {error && <p role="alert" className="text-destructive">{error}</p>}

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <section aria-labelledby="profile-details-title" className="space-y-4">
          <h2 id="profile-details-title" className="text-lg font-semibold">Data profil</h2>
          <div className="space-y-2"><Label htmlFor="category">Kategori</Label>
            <select id="category" className="min-h-11 w-full rounded-md border bg-background px-3" value={form.category} onChange={e => setField("category", e.target.value === "role_model" ? "role_model" : "change_agent")}>
              <option value="role_model">Role Model</option>
              <option value="change_agent">Agen Perubahan</option>
            </select>
          </div>
          <div className="space-y-2"><Label htmlFor="name">Nama</Label><Input id="name" className="min-h-11" required maxLength={255} value={form.name} onChange={e => setField("name", e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="position">Jabatan</Label><Input id="position" className="min-h-11" required maxLength={255} value={form.position} onChange={e => setField("position", e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="period">Periode</Label><Input id="period" className="min-h-11" required maxLength={100} value={form.period} onChange={e => setField("period", e.target.value)} placeholder="Contoh: Semester II 2026" /></div>
        </section>

        <div className="space-y-6">
          <section aria-labelledby="profile-photo-title" className="space-y-2">
            <h2 id="profile-photo-title" className="text-lg font-semibold">Foto profil</h2>
            <div className="space-y-2"><Label htmlFor="photo">Foto</Label><Input ref={photoInput} id="photo" type="file" accept="image/jpeg,image/png,image/webp" required={!profileId && !selectedMedia} onChange={e => {
              const file = e.target.files?.[0] ?? null;
              if (preview.startsWith("blob:")) revoke(preview);
              setPhoto(file);
              if (file) setSelectedMedia(null);
              setPreview(file ? (create(file) ?? "") : "");
            }} />
              <Button type="button" variant="outline" className="min-h-11" onClick={() => setPickerOpen(true)}>Pilih dari Berkas</Button>
              <p className="text-sm text-muted-foreground">JPEG, PNG atau WebP, maksimal 5 MB.</p>
              <div className="flex justify-center pt-2">
                {preview ? (
                  <Image src={preview} alt="Pratinjau foto profil" width={240} height={320} unoptimized className="aspect-[3/4] w-56 rounded-md border object-cover object-center" />
                ) : (
                  <div className="flex aspect-[3/4] w-56 flex-col items-center justify-center gap-2 rounded-md border border-dashed p-4 text-center">
                    <ImagePlus className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
                    <p className="text-sm font-medium text-muted-foreground">Belum ada foto</p>
                    <p className="text-xs text-muted-foreground">Rasio 3:4, dipotong otomatis di tengah.</p>
                  </div>
                )}
              </div>
            </div>
          </section>

          <section aria-labelledby="profile-display-title" className="space-y-4">
            <h2 id="profile-display-title" className="text-lg font-semibold">Pengaturan tampilan</h2>
            <div className="space-y-2"><Label htmlFor="sort_order">Urutan</Label><Input id="sort_order" className="min-h-11" type="number" min={0} max={2147483647} required value={form.sort_order} onChange={e => setField("sort_order", Number(e.target.value))} /></div>
            <div className="flex min-h-11 items-center gap-3"><input id="is_active" type="checkbox" checked={form.is_active} onChange={e => setField("is_active", e.target.checked)} /><Label htmlFor="is_active">Tampilkan di sidebar</Label></div>
          </section>
        </div>
      </div>

      <div className="flex gap-3">
        <Button type="submit" className="min-h-11" disabled={saving}>{saving ? "Menyimpan..." : "Simpan"}</Button>
        <Button type="button" variant="outline" className="min-h-11" asChild><Link href="/cms/dashboard/personnel-profiles">Batal</Link></Button>
      </div>
      <MediaLibraryBrowser
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        filterType="image"
        title="Pilih Foto Profil"
        onSelect={(file) => {
          if (preview.startsWith("blob:")) revoke(preview);
          if (photoInput.current) photoInput.current.value = "";
          setPhoto(null);
          setSelectedMedia(file);
          setPreview(file.url);
          setPickerOpen(false);
        }}
      />
    </form>
  );
}
