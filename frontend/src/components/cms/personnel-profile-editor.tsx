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

import styles from "./personnel-profile-editor.module.css";

import type { AdminMediaFile, AdminPersonnelProfile, AdminResourceResponse } from "@/lib/cms-admin-types";

const EMPTY = { name: "", category: "role_model" as AdminPersonnelProfile["category"], position: "", period: "", sort_order: 0, is_active: false };

export default function PersonnelProfileEditor({ profileId }: { profileId?: number }) {
  const [photo, setPhoto] = useState<File | null>(null);
  const [selectedMedia, setSelectedMedia] = useState<AdminMediaFile | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const uploadButton = useRef<HTMLButtonElement>(null);
  const [preview, setPreview] = useState("");
  const { create, revoke } = useObjectUrlPool();
  const { form, setField, loading, saving, error, setError, submit } = useResourceForm({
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

  const statusBadge = (
    <span className={`${styles.badge} ${form.is_active ? styles.badgeActive : styles.badgeInactive}`}>
      <span aria-hidden="true" className={styles.badgeDot} />
      {form.is_active ? "Aktif" : "Tidak aktif"}
    </span>
  );
  const photoLabel = photo
    ? photo.name
    : selectedMedia
      ? selectedMedia.original_name
      : profileId && preview
        ? `Foto saat ini: ${preview.split("/").pop()}`
        : null;

  if (loading) return <p role="status" className="text-muted-foreground">Memuat profil...</p>;
  return (
    <form aria-labelledby="personnel-profile-title" className={styles.editor} onSubmit={event => {
      event.preventDefault();
      void submit(async () => {
        const data = new FormData();
        for (const [key, value] of Object.entries(form)) data.append(key, typeof value === "boolean" ? (value ? "1" : "0") : String(value));
        if (photo) data.append("photo", photo);
        if (selectedMedia) data.append("media_file_id", String(selectedMedia.id));
        await adminFormRequest(`admin/personnel-profiles${profileId ? `/${profileId}` : ""}`, { method: profileId ? "PUT" : "POST", formData: data });
      });
    }}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <h1 id="personnel-profile-title" className={styles.title}>{profileId ? "Edit Profil" : "Tambah Profil"}</h1>
          {form.name && <p className={styles.subtitle}>{form.name}</p>}
          <p className={styles.note}>Hanya satu Role Model boleh aktif. Agen Perubahan dapat memiliki beberapa profil aktif.</p>
        </div>
        {statusBadge}
      </header>
      {error && <p id="personnel-profile-error" role="alert" className={styles.error}>{error}</p>}

      <div className={styles.layout}>
        <div className={styles.identity}>
          <section aria-labelledby="profile-photo-title" className={styles.photoSection}>
            <h2 id="profile-photo-title" className={styles.identityTitle}>Foto profil</h2>
            <div className={styles.portraitFrame}>
              {preview ? (
                <Image src={preview} alt="Pratinjau foto profil" width={240} height={320} unoptimized className={`${styles.portrait} aspect-[3/4] w-full object-cover object-center`} />
              ) : (
                <div className={styles.placeholder}>
                  <ImagePlus className={styles.placeholderIcon} aria-hidden="true" />
                  <p className={styles.placeholderTitle}>Belum ada foto</p>
                  <p className={styles.placeholderText}>Rasio 3:4, dipotong otomatis di tengah.</p>
                </div>
              )}
            </div>
            <div className={styles.photoActions}>
              <button ref={uploadButton} type="button" className={styles.uploadButton} aria-describedby={error ? "personnel-profile-error" : undefined} onClick={() => photoInput.current?.click()}>Unggah Foto</button>
              <button type="button" className={styles.pickButton} onClick={() => setPickerOpen(true)}>Pilih dari Berkas</button>
            </div>
            <div>
              <Label htmlFor="photo" className="sr-only">Foto</Label>
              {/* Native input, no Tailwind Input: its w-full utility beat the
                  sr-only 1px width and stretched the box to the viewport. */}
              <input ref={photoInput} id="photo" type="file" tabIndex={-1} accept="image/jpeg,image/png,image/webp" required={!profileId && !selectedMedia} className={styles.fileInput} onInvalid={event => {
                event.preventDefault();
                setError("Pilih foto profil melalui Unggah Foto atau Pilih dari Berkas.");
                uploadButton.current?.focus();
              }} onChange={e => {
                const file = e.target.files?.[0] ?? null;
                if (preview.startsWith("blob:")) revoke(preview);
                setPhoto(file);
                if (file) {
                  setSelectedMedia(null);
                  setError(null);
                }
                setPreview(file ? (create(file) ?? "") : "");
              }} />
            </div>
            {photoLabel && <p className={styles.photoLabel}>{photoLabel}</p>}
            <p className={styles.photoHelper}>JPEG, PNG atau WebP, maksimal 5&nbsp;MB.</p>
          </section>

          <section aria-labelledby="profile-identity-title" className={styles.identityMeta}>
            <h2 id="profile-identity-title" className={styles.identityTitle}>Identitas profil</h2>
            <p className={form.name ? styles.identityName : `${styles.identityName} ${styles.identityNameEmpty}`}>{form.name || "Nama belum diisi"}</p>
            {form.position && <p className={styles.identityPosition}>{form.position}</p>}
            {form.period && <p className={styles.identityPeriod}>Periode: {form.period}</p>}
            <div className={styles.identityBadge}>{statusBadge}</div>
            <p className={styles.identityNote}>Profil aktif tampil di sidebar publik mengikuti urutan tampil.</p>
          </section>
        </div>

        <div className={styles.fields}>
          <section aria-labelledby="profile-details-title" className={styles.section}>
            <h2 id="profile-details-title" className={styles.sectionTitle}>Data profil</h2>
            <p className={styles.sectionNote}>Data dasar identitas profil pengurus. Kategori menentukan aturan status aktifnya.</p>
            <fieldset className={styles.category}>
              <legend className={styles.legend}>Kategori</legend>
              <div className={styles.choices}>
                <label className={styles.choice}>
                  <input type="radio" name="category" value="role_model" className={styles.radio} checked={form.category === "role_model"} onChange={() => setField("category", "role_model")} aria-labelledby="category-role-title" />
                  <span className={styles.choiceBody}>
                    <span id="category-role-title" className={styles.choiceTitle}>Role Model</span>
                    <span className={styles.choiceDesc}>Satu profil aktif</span>
                  </span>
                </label>
                <label className={styles.choice}>
                  <input type="radio" name="category" value="change_agent" className={styles.radio} checked={form.category === "change_agent"} onChange={() => setField("category", "change_agent")} aria-labelledby="category-agent-title" />
                  <span className={styles.choiceBody}>
                    <span id="category-agent-title" className={styles.choiceTitle}>Agen Perubahan</span>
                    <span className={styles.choiceDesc}>Beberapa profil aktif</span>
                  </span>
                </label>
              </div>
            </fieldset>
            <div className={styles.field}>
              <Label htmlFor="name">Nama</Label>
              <Input id="name" className="min-h-11" required maxLength={255} value={form.name} onChange={e => setField("name", e.target.value)} />
            </div>
            <div className={styles.pair}>
              <div className={styles.field}>
                <Label htmlFor="position">Jabatan</Label>
                <Input id="position" className="min-h-11" required maxLength={255} value={form.position} onChange={e => setField("position", e.target.value)} />
              </div>
              <div className={styles.field}>
                <Label htmlFor="period">Periode</Label>
                <Input id="period" className="min-h-11" required maxLength={100} value={form.period} onChange={e => setField("period", e.target.value)} placeholder="Contoh: Semester II 2026" />
              </div>
            </div>
          </section>

          <section aria-labelledby="profile-display-title" className={styles.section}>
            <h2 id="profile-display-title" className={styles.sectionTitle}>Pengaturan tampilan</h2>
            <div className={styles.pair}>
              <div className={styles.field}>
                <Label htmlFor="sort_order">Urutan</Label>
                <Input id="sort_order" className="min-h-11" type="number" min={0} max={2147483647} required value={form.sort_order} onChange={e => setField("sort_order", Number(e.target.value))} />
              </div>
              <div className={styles.field}>
                <span className={styles.miniLabel}>Status</span>
                <div className={styles.checkRow}>
                  <input id="is_active" type="checkbox" className={styles.checkbox} checked={form.is_active} onChange={e => setField("is_active", e.target.checked)} />
                  <Label htmlFor="is_active">Tampilkan di sidebar</Label>
                </div>
              </div>
            </div>
            <p className={styles.sectionNote}>{form.category === "role_model" ? "Hanya satu Role Model yang boleh aktif." : "Agen Perubahan dapat memiliki beberapa profil aktif."}</p>
          </section>

          <div className={styles.actions}>
            <Button type="submit" className="min-h-11" disabled={saving}>{saving ? "Menyimpan..." : "Simpan"}</Button>
            <Button type="button" variant="outline" className="min-h-11" asChild><Link href="/cms/dashboard/personnel-profiles">Batal</Link></Button>
          </div>
        </div>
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
          setError(null);
          setPreview(file.url);
          setPickerOpen(false);
        }}
      />
    </form>
  );
}
