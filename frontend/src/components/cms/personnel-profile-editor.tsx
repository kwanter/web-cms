"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { useFormDirty } from "@/components/cms/editor-dirty";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useObjectUrlPool } from "@/hooks/use-object-url-pool";
import { useResourceForm } from "@/hooks/use-resource-form";
import { adminFormRequest, adminShow, ValidationError } from "@/lib/cms-admin-client";

import type { AdminPersonnelProfile, AdminResourceResponse } from "@/lib/cms-admin-types";

const EMPTY = { name: "", category: "role_model" as AdminPersonnelProfile["category"], position: "", period: "", sort_order: 0, is_active: false };

export default function PersonnelProfileEditor({ profileId }: { profileId?: number }) {
  const [photo, setPhoto] = useState<File | null>(null);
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
  useFormDirty({ ...form, photo: photo?.name ?? null }, !loading);

  if (loading) return <p role="status">Memuat profil...</p>;
  return (
    <form className="max-w-2xl space-y-6" onSubmit={event => {
      event.preventDefault();
      void submit(async () => {
        const data = new FormData();
        for (const [key, value] of Object.entries(form)) data.append(key, typeof value === "boolean" ? (value ? "1" : "0") : String(value));
        if (photo) data.append("photo", photo);
        await adminFormRequest(`admin/personnel-profiles${profileId ? `/${profileId}` : ""}`, { method: profileId ? "PUT" : "POST", formData: data });
      });
    }}>
      <h1 className="text-2xl font-bold">{profileId ? "Edit Profil" : "Tambah Profil"}</h1>
      <p className="text-sm text-muted-foreground">Hanya satu Role Model boleh aktif. Agen Perubahan dapat memiliki beberapa profil aktif.</p>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <div className="space-y-2"><Label htmlFor="category">Kategori</Label>
        <select id="category" className="min-h-11 w-full rounded-md border bg-background px-3" value={form.category} onChange={e => setField("category", e.target.value === "role_model" ? "role_model" : "change_agent")}>
          <option value="role_model">Role Model</option><option value="change_agent">Agen Perubahan</option>
        </select>
      </div>
      <div className="space-y-2"><Label htmlFor="name">Nama</Label><Input id="name" required maxLength={255} value={form.name} onChange={e => setField("name", e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="position">Jabatan</Label><Input id="position" required maxLength={255} value={form.position} onChange={e => setField("position", e.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="period">Periode</Label><Input id="period" required maxLength={100} value={form.period} onChange={e => setField("period", e.target.value)} placeholder="Contoh: Semester II 2026" /></div>
      <div className="space-y-2"><Label htmlFor="photo">Foto</Label><Input id="photo" type="file" accept="image/jpeg,image/png,image/webp" required={!profileId} onChange={e => {
        const file = e.target.files?.[0] ?? null;
        if (preview.startsWith("blob:")) revoke(preview);
        setPhoto(file);
        setPreview(file ? (create(file) ?? "") : "");
      }} /><p className="text-sm text-muted-foreground">JPEG, PNG atau WebP, maksimal 5 MB.</p>
      {preview && <Image src={preview} alt="Pratinjau foto profil" width={160} height={200} unoptimized className="h-48 w-40 rounded-md object-contain" />}</div>
      <div className="space-y-2"><Label htmlFor="sort_order">Urutan</Label><Input id="sort_order" type="number" min={0} max={2147483647} required value={form.sort_order} onChange={e => setField("sort_order", Number(e.target.value))} /></div>
      <div className="flex min-h-11 items-center gap-3"><input id="is_active" type="checkbox" checked={form.is_active} onChange={e => setField("is_active", e.target.checked)} /><Label htmlFor="is_active">Tampilkan di sidebar</Label></div>
      <div className="flex gap-3"><Button type="submit" disabled={saving}>{saving ? "Menyimpan..." : "Simpan"}</Button><Button type="button" variant="outline" asChild><Link href="/cms/dashboard/personnel-profiles">Batal</Link></Button></div>
    </form>
  );
}
